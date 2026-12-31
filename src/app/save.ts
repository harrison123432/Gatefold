import { toast } from './ui';
type Downloads = { save(f: { filename: string; data: Blob }): Promise<unknown> };
const host = () => (window as unknown as { claude?: { use(n: string): Promise<Downloads | null> } }).claude;

/** Saves a file. On claude.ai pages ordinary downloads are blocked, so this uses the host's own save there. */
export async function saveFile(filename: string, text: string): Promise<boolean> {
  const data = new Blob([text], { type: 'application/json' });
  const claude = host();
  if (claude?.use) {
    const d = await claude.use('downloads').catch(() => null);
    if (d) { try { await d.save({ filename, data }); return true; } catch { toast('The file was not saved.', { bad: true }); return false; } }
    toast("Files can't be saved from this page. Use Copy profile text instead.", { bad: true });
    return false;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return true;
}
export async function copyText(text: string, done: string) {
  try { await navigator.clipboard.writeText(text); toast(done); } catch { toast("This browser didn't allow copying.", { bad: true }); }
}
