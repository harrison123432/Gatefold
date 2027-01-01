import { useState } from 'react';
import type { Library } from '../shared/types.ts';
import { DetailsFields, gb } from './kit.tsx';
import { addFiles, clearDone, editUpload, removeUpload, startUploads, useUploads, type Job } from './uploads.ts';

const complete = (j: Job) => !!j.details.title.trim() && (j.details.kind === 'movie' || (j.details.season !== null && j.details.episode !== null));
const WORDS = { checking: 'Checking…', blocked: '', ready: 'Ready', waiting: 'Waiting', uploading: 'Uploading', done: 'In your library', failed: '' };

export function Upload({ library }: { library: Library }) {
  const jobs = useUploads(), [over, setOver] = useState(false);
  const ready = jobs.filter((j) => j.state === 'ready' || j.state === 'failed');
  return (
    <section>
      <h1>Add videos</h1>
      <label className={over ? 'drop over' : 'drop'} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void addFiles(e.dataTransfer.files); }}>
        <input type="file" multiple accept="video/*,.mkv" onChange={(e) => { void addFiles([...e.target.files ?? []]); e.target.value = ''; }} />
        <strong>Drop videos here, or choose files</strong>
        <small>MP4 files with H.264 video and AAC sound play on every device.</small>
      </label>
      <p className="space"><progress max={library.maxBytes} value={library.usedBytes} aria-label="Space used" /> {gb(library.usedBytes)} of {gb(library.maxBytes)} used</p>
      <ul className="jobs">
        {jobs.map((j) => (
          <li key={j.key} className={j.state}>
            <p><span className="file">{j.file.name}</span> <small>{gb(j.file.size)}</small></p>
            {(j.state === 'ready' || j.state === 'failed') && <DetailsFields value={j.details} onChange={(d) => editUpload(j.key, d)} />}
            {j.state === 'uploading' && <progress max={j.file.size} value={j.sent} aria-label={`Uploading ${j.file.name}`} />}
            <p className="state">{j.note ?? WORDS[j.state]}{j.state === 'uploading' && ` ${Math.floor(j.sent / j.file.size * 100)}%`}
              {j.state !== 'uploading' && j.state !== 'done' && <button className="plain" onClick={() => removeUpload(j.key)}>Remove</button>}</p>
          </li>
        ))}
      </ul>
      <p className="actions">
        {ready.length > 0 && <button className="main" disabled={!ready.every(complete)} onClick={startUploads}>{ready.some((j) => j.state === 'failed') ? 'Try again' : `Upload ${ready.length} video${ready.length === 1 ? '' : 's'}`}</button>}
        {jobs.some((j) => j.state === 'done') && <button onClick={clearDone}>Clear finished</button>}
      </p>
      {jobs.some((j) => j.state === 'uploading') && <p>Keep this page open. If it’s interrupted, choose the same file again and it carries on.</p>}
    </section>
  );
}
