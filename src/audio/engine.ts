/**
 * Sound output. Knows nothing about the library or the theme.
 * Two <audio> elements feed one analyser so songs can overlap during a crossfade.
 */
type Handlers = { time(t: number, d: number): void; ended(): void; error(message: string): void; playing(on: boolean): void; waiting(on: boolean): void };

class Engine {
  private ctx?: AudioContext;
  private els: HTMLAudioElement[] = [];
  private gains: GainNode[] = [];
  private master?: GainNode;
  private analyser?: AnalyserNode;
  private cur = 0;
  private rate = 1;
  private volume = 0.8;
  private sink = '';
  private pauseTimer?: ReturnType<typeof setTimeout>;
  private bins = new Uint8Array(256);
  on: Handlers = { time() {}, ended() {}, error() {}, playing() {}, waiting() {} };

  private init() {
    if (this.els.length) return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume ** 2;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512; this.analyser.smoothingTimeConstant = 0.82;
    this.analyser.connect(this.master).connect(this.ctx.destination);
    for (let i = 0; i < 2; i++) {
      const el = new Audio();
      el.preload = 'auto'; el.crossOrigin = 'anonymous';
      const g = this.ctx.createGain();
      this.ctx.createMediaElementSource(el).connect(g).connect(this.analyser);
      const mine = () => this.els[this.cur] === el;
      el.ontimeupdate = () => mine() && this.on.time(el.currentTime, el.duration || 0);
      el.ondurationchange = () => mine() && this.on.time(el.currentTime, el.duration || 0);
      el.onended = () => mine() && this.on.ended();
      el.onplay = () => mine() && this.on.playing(true);
      el.onpause = () => mine() && !el.ended && this.on.playing(false);
      el.onwaiting = () => mine() && this.on.waiting(true);
      el.onplaying = el.oncanplay = () => mine() && this.on.waiting(false);
      el.onerror = () => mine() && el.getAttribute('src') && this.on.error(el.error?.code === 4 ? "This browser can't play that file type." : 'The audio could not be loaded.');
      this.els.push(el); this.gains.push(g);
    }
    if (this.sink) this.setSink(this.sink).catch(() => {});
  }

  async load(url: string, o: { play: boolean; fade?: number; at?: number }) {
    this.init();
    const ctx = this.ctx!, old = this.els[this.cur], oldGain = this.gains[this.cur].gain;
    const fade = o.play && !old.paused && !old.ended ? (o.fade ?? 0) : 0;
    clearTimeout(this.pauseTimer);
    this.cur ^= 1;
    const el = this.els[this.cur], gain = this.gains[this.cur].gain, now = ctx.currentTime;
    gain.cancelScheduledValues(now); oldGain.cancelScheduledValues(now);
    if (fade) {
      gain.setValueAtTime(0, now); gain.linearRampToValueAtTime(1, now + fade);
      oldGain.setValueAtTime(oldGain.value, now); oldGain.linearRampToValueAtTime(0, now + fade);
      this.pauseTimer = setTimeout(() => old.pause(), fade * 1000 + 60);
    } else { old.pause(); gain.setValueAtTime(1, now); }
    el.src = url; el.playbackRate = el.defaultPlaybackRate = this.rate;
    if (o.at) el.currentTime = o.at;
    if (o.play) await this.play();
  }
  async play() {
    this.init();
    // Don't wait on resume(): browsers leave it pending until the first click.
    void this.ctx!.resume();
    await this.els[this.cur].play();
  }
  pause() { this.els.forEach((e) => e.pause()); clearTimeout(this.pauseTimer); }
  stop() { this.els.forEach((e) => { e.pause(); e.removeAttribute('src'); e.load(); }); }
  seek(t: number) { const e = this.els[this.cur]; if (e) { e.currentTime = t; this.on.time(t, e.duration || 0); } }
  get time() { return this.els[this.cur]?.currentTime ?? 0; }
  setVolume(v: number) { this.volume = v; this.master?.gain.setTargetAtTime(v ** 2, this.ctx!.currentTime, 0.015); }
  setRate(r: number) { this.rate = r; this.els.forEach((e) => { e.playbackRate = e.defaultPlaybackRate = r; }); }

  get canPickOutput() { return typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype; }
  async setSink(id: string) { this.sink = id; await (this.ctx as unknown as { setSinkId?(id: string): Promise<void> })?.setSinkId?.(id); }

  /** Frequency levels for visualisers. Silent when nothing is playing. */
  spectrum(): Uint8Array { this.analyser?.getByteFrequencyData(this.bins); return this.bins; }
  level(): number { const b = this.spectrum(); let s = 0; for (let i = 1; i < 14; i++) s += b[i]; return s / (13 * 255); }
}
export const engine = new Engine();
