import { openAsBlob } from 'node:fs';
import { inspectMp4 } from '../../shared/mp4.ts';

for (const file of process.argv.slice(2)) {
  const result = await inspectMp4(await openAsBlob(file));
  if (!result.ok) { console.log(`${file}: ${result.why}`); process.exitCode = 1; }
}
