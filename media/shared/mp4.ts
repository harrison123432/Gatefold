/** Reads just enough of an MP4 to know whether an iPhone, an Apple TV and a Windows browser can all play it. */
export type Mp4Check = { ok: true } | { ok: false; why: string };

const CONTAINERS = new Set(['trak', 'mdia', 'minf', 'stbl']);
const no = (why: string): Mp4Check => ({ ok: false, why });

interface Box { type: string; start: number; end: number }
const fourcc = (v: DataView, at: number) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));

function header(v: DataView, at: number, limit: number): { type: string; head: number; size: number } | null {
  if (at + 8 > v.byteLength) return null;
  let size = v.getUint32(at), head = 8;
  if (size === 1) {
    if (at + 16 > v.byteLength) return null;
    size = Number(v.getBigUint64(at + 8)); head = 16;
  } else if (size === 0) size = limit;
  return size < head ? null : { type: fourcc(v, at + 4), head, size };
}

function* boxes(v: DataView, start: number, end: number): Generator<Box> {
  for (let at = start; at < end;) {
    const h = header(v, at, end - at);
    if (!h || at + h.size > end) return;
    yield { type: h.type, start: at + h.head, end: at + h.size };
    at += h.size;
  }
}

/** The first sample description of every track. */
function* samples(v: DataView, start: number, end: number): Generator<Box> {
  for (const b of boxes(v, start, end)) {
    if (CONTAINERS.has(b.type)) yield* samples(v, b.start, b.end);
    else if (b.type === 'stsd') { const first = boxes(v, b.start + 8, b.end).next(); if (!first.done) yield first.value; }
  }
}

const VIDEO = new Set(['avc1', 'avc3', 'hvc1', 'hev1', 'dvh1', 'dvhe', 'av01', 'vp08', 'vp09', 'mp4v']);
const AUDIO = new Set(['mp4a', 'ac-3', 'ec-3', 'Opus', 'fLaC', 'alac', 'dtsc', 'dtsh', 'dtsl', 'mlpa', '.mp3']);

export async function inspectMp4(file: Blob): Promise<Mp4Check> {
  let moov: DataView | null = null;
  for (let at = 0; at + 8 <= file.size;) {
    const h = header(new DataView(await file.slice(at, at + 16).arrayBuffer()), 0, file.size - at);
    if (!h || (at === 0 && h.type !== 'ftyp')) return no('it isn’t an MP4');
    if (h.type === 'moov') {
      if (h.size > 200e6 || at + h.size > file.size) return no('the file looks damaged');
      moov = new DataView(await file.slice(at + h.head, at + h.size).arrayBuffer());
      break;
    }
    at += h.size;
  }
  if (!moov) return no('the file looks damaged or incomplete');
  const found = [...samples(moov, 0, moov.byteLength)];
  const video = found.find((b) => VIDEO.has(b.type));
  const audio = found.find((b) => AUDIO.has(b.type));
  if (!video) return no('it has no video');
  if (video.type !== 'avc1' && video.type !== 'avc3') return no('its video isn’t H.264');
  // A video sample description has 78 fixed bytes before its own boxes.
  for (const b of boxes(moov, video.start + 78, video.end)) {
    if (b.type === 'avcC' && moov.getUint8(b.start + 1) > 100) return no('its video is 10-bit or another H.264 type some devices can’t play');
  }
  if (audio && audio.type !== 'mp4a') return no('its sound isn’t AAC');
  return { ok: true };
}
