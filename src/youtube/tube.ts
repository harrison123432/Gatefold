import { toast } from '../app/ui';

/**
 * YouTube's official embedded player (IFrame Player API), made to answer to the same calls as Gatefold's own sound engine.
 * The video stays in view while it plays. When the window is hidden or minimised it pauses, as YouTube's rules ask.
 */
interface Player { loadVideoById(o: { videoId: string; startSeconds?: number }): void; cueVideoById(o: { videoId: string; startSeconds?: number }): void; playVideo(): void; pauseVideo(): void; stopVideo(): void; seekTo(s: number, ahead: boolean): void; setVolume(v: number): void; unMute(): void; setPlaybackRate(r: number): void; getCurrentTime(): number; getDuration(): number; destroy(): void }
type Page = typeof globalThis & { YT?: { Player: new (el: HTMLElement, o: object) => Player }; onYouTubeIframeAPIReady?: () => void };
type Handlers = { time(t: number, d: number): void; ended(): void; error(message: string): void; playing(on: boolean): void; waiting(on: boolean): void };
const page = globalThis as Page, PLAYING = 1, PAUSED = 2, ENDED = 0, BUFFERING = 3;
const PROBLEMS: Record<number, string> = { 2: "YouTube doesn't know that video.", 5: "YouTube's player couldn't play that video.", 100: 'That video was removed or made private.', 101: "YouTube won't play that one here. Try another version of the song.", 150: "YouTube won't play that one here. Try another version of the song.", 153: 'YouTube refused to play inside Gatefold (error 153).' };

let loading: Promise<void> | null = null;
/** Loads YouTube's player code. Done early, because phones only allow sound that starts right after a tap. */
export function warm() {
  return (loading ??= new Promise<void>((ok, no) => {
    if (page.YT?.Player) { ok(); return; }
    page.onYouTubeIframeAPIReady = () => ok();
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
    s.onerror = () => { loading = null; s.remove(); no(new Error("YouTube's player couldn't load. An ad blocker or the network you're on may be stopping it.")); };
    document.head.append(s);
  }));
}

class Tube {
  on: Handlers = { time() {}, ended() {}, error() {}, playing() {}, waiting() {} };
  private box: HTMLElement | null = null;
  private player: Player | null = null;
  private ready = false;
  private want: { id: string; at: number; play: boolean } | null = null;
  private live = false;
  /** Playing, or about to be. */
  private asked = false;
  /** Paused by us because the window was hidden. */
  private paused = false;
  private held = false;
  private from = 0; private since = 0; private rate = 1; private volume = 80;
  private timer?: ReturnType<typeof setInterval>;

  constructor() { if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => this.seenOrNot()); }
  private seenOrNot() {
    if (document.hidden && this.asked) { this.paused = true; this.player?.pauseVideo(); }
    else if (!document.hidden && this.paused) { this.paused = false; if (this.held) this.start(); else this.player?.playVideo(); }
  }
  /** Gives the player its place on the page. */
  attach(box: HTMLElement) { this.box = box; if (this.want) void this.build(); }
  detach() { clearInterval(this.timer); try { this.player?.destroy(); } catch { /* Already gone. */ } this.player = null; this.ready = this.live = this.paused = this.asked = false; this.box?.replaceChildren(); this.box = null; }

  load(id: string, o: { play: boolean; at?: number }) {
    this.want = { id, at: o.at ?? 0, play: o.play }; this.asked = o.play; this.live = this.paused = false; this.mark(o.at ?? 0);
    if (this.ready) this.start(); else if (this.box) void this.build();
  }
  private start() {
    this.held = false;
    const w = this.want!, o = { videoId: w.id, startSeconds: w.at };
    // Nothing starts while it can't be seen. It begins when the window is back.
    if (w.play && document.hidden) { this.paused = this.held = true; this.player!.cueVideoById(o); return; }
    if (w.play) this.player!.loadVideoById(o); else this.player!.cueVideoById(o);
  }
  private async build() {
    if (this.player) return;
    try { await warm(); } catch (e) { this.on.error((e as Error).message); return; }
    if (this.player || !this.box || !this.want) return;
    const el = document.createElement('div'); this.box.replaceChildren(el);
    this.player = new page.YT!.Player(el, {
      width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0, ...(location.protocol.startsWith('http') ? { origin: location.origin } : {}) },
      events: {
        onReady: () => { this.ready = true; this.player!.setVolume(this.volume); this.start(); },
        onStateChange: (e: { data: number }) => this.changed(e.data),
        onError: (e: { data: number }) => { this.live = false; this.on.error(PROBLEMS[e.data] ?? `YouTube's player stopped (error ${e.data}).`); },
        onAutoplayBlocked: () => { this.live = false; this.on.waiting(false); this.on.playing(false); toast('Press play on the video to start.'); },
      },
    });
  }
  private changed(s: number) {
    clearInterval(this.timer);
    if (s === PLAYING) {
      if (document.hidden) { this.paused = true; this.player!.pauseVideo(); return; }
      this.live = this.asked = true; this.paused = false; this.player!.setPlaybackRate(this.rate); this.mark(this.player!.getCurrentTime());
      this.on.waiting(false); this.on.playing(true);
      this.timer = setInterval(() => { const t = this.player?.getCurrentTime?.() ?? 0; if (Math.abs(t - this.time) > 0.35) this.mark(t); this.on.time(this.time, this.player?.getDuration?.() ?? 0); }, 250);
    } else if (s === PAUSED) { this.live = false; if (!this.paused) this.asked = false; this.mark(this.player!.getCurrentTime()); this.on.waiting(false); this.on.playing(false); }
    else if (s === BUFFERING) { this.live = false; this.mark(this.player!.getCurrentTime()); this.on.waiting(true); }
    else if (s === ENDED) { this.live = false; this.on.ended(); }
  }
  private mark(t: number) { this.from = t; this.since = performance.now(); }
  /** Worked out between YouTube's own reports, so lyrics move smoothly. */
  get time() { return this.live ? this.from + ((performance.now() - this.since) / 1000) * this.rate : this.from; }
  async play() { this.paused = false; this.asked = true; if (!this.player) throw new Error('Not started'); this.player.playVideo(); }
  pause() { this.paused = this.asked = false; this.player?.pauseVideo?.(); }
  stop() { this.want = null; this.held = false; this.live = this.paused = this.asked = false; clearInterval(this.timer); if (this.ready) this.player?.stopVideo(); }
  seek(t: number) { this.mark(t); if (this.want) this.want.at = t; if (this.ready) this.player?.seekTo(t, true); this.on.time(t, this.player?.getDuration?.() ?? 0); }
  setVolume(v: number) { this.volume = Math.round(v * 100); if (this.ready) { this.player?.setVolume(this.volume); if (v) this.player?.unMute(); } }
  setRate(r: number) { this.mark(this.time); this.rate = r; if (this.ready) this.player?.setPlaybackRate(r); }
}
export const tube = new Tube();
