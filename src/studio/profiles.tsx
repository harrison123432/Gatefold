import { useState } from 'react';
import { ClipboardCopy, ClipboardPaste, Copy, Download, FileUp, MoreHorizontal, Pencil, Share2, Trash2, TriangleAlert } from 'lucide-react';
import { copyText, saveFile } from '../app/save';
import { closeDialog, openDialog, toast } from '../app/ui';
import type { Profile } from '../theme/presets';
import { MAX_FILE_BYTES, parseProfile, profileFilename, serialiseProfile, type ImportResult } from '../theme/profileFile';
import { activeProfile, allProfiles, isEdited, useTheme } from '../theme/store';
import { Button, Confirm, Dialog, Menu, pickFiles } from '../ui/kit';
import { Preview, type PreviewView } from './Preview';

const VIEWS: [PreviewView, string][] = [['app', 'Home'], ['player', 'Player'], ['lyrics', 'Lyrics']];
export function ViewTabs({ view, set }: { view: PreviewView; set(v: PreviewView): void }) {
  return <div className="tabs small" role="tablist">{VIEWS.map(([v, n]) => <button key={v} role="tab" aria-selected={view === v} onClick={() => set(v)}>{n}</button>)}</div>;
}

export function ImportDialog({ result }: { result: ImportResult }) {
  const [view, setView] = useState<PreviewView>('app'), s = useTheme.getState();
  const keep = (apply: boolean) => { s.saveAs(result.name, result.description, result.creator, result.theme, apply); closeDialog(); toast(apply ? `${result.name} applied.` : `${result.name} saved to your profiles.`); };
  const full = () => { closeDialog(); s.tryOn({ id: '', ...result, updatedAt: Date.now() }); };
  return <Dialog title={`Import ${result.name}`} wide>
    {(result.creator || result.description) && <p>{result.creator && <>By {result.creator}. </>}{result.description}</p>}
    <ViewTabs view={view} set={setView} /><Preview theme={result.theme} view={view} />
    {result.warnings.length > 0 && <div className="warnings" role="status"><b><TriangleAlert size={18} />{result.warnings.length === 1 ? 'One setting' : `${result.warnings.length} settings`} couldn't be used</b><ul>{result.warnings.slice(0, 30).map((w, i) => <li key={i}>{w}</li>)}</ul>{result.warnings.length > 30 && <p>And {result.warnings.length - 30} more.</p>}<p>Everything else will work.</p></div>}
    <footer><Button kind="quiet" onClick={closeDialog}>Cancel</Button><Button kind="quiet" onClick={full}>Try full size</Button><Button kind="quiet" onClick={() => keep(false)}>Save only</Button><Button onClick={() => keep(true)}>Apply Profile</Button></footer></Dialog>;
}
export function readProfileText(text: string) {
  try { openDialog(<ImportDialog result={parseProfile(text)} />); } catch (e) { toast((e as Error).message, { bad: true }); }
}
export async function readProfileFile(f?: File) {
  if (!f) return;
  if (f.size > MAX_FILE_BYTES) { toast('That file is too large to be a profile (the limit is 24 MB).', { bad: true }); return; }
  readProfileText(await f.text());
}
export const importProfile = () => pickFiles('.json,application/json', false, ([f]) => void readProfileFile(f));

export function PasteDialog() {
  const [v, set] = useState('');
  return <Dialog title="Paste a profile"><label className="field"><span>Profile text</span><textarea rows={8} autoFocus value={v} onChange={(e) => set(e.target.value)} spellCheck={false} /></label><footer><Button kind="quiet" onClick={closeDialog}>Cancel</Button><Button disabled={!v.trim()} onClick={() => readProfileText(v)}>Preview</Button></footer></Dialog>;
}

const canShare = () => { try { return !!navigator.canShare?.({ files: [new File(['{}'], 'a.json', { type: 'application/json' })] }) && window.top === window; } catch { return false; } };
export function ExportDialog({ profile }: { profile: Profile }) {
  const [name, setName] = useState(profile.name), [description, setDesc] = useState(profile.builtin ? '' : profile.description), [creator, setCreator] = useState(profile.builtin ? '' : profile.creator);
  const make = () => serialiseProfile({ name: name.trim(), description: description.trim(), creator: creator.trim(), theme: profile.theme });
  const file = profileFilename(name), note = (d: boolean) => d && toast("Your video background stayed on this device. Videos don't fit in a profile.");
  const save = async (e: React.FormEvent) => { e.preventDefault(); const { json, droppedVideo } = make(); if (await saveFile(file, json)) { closeDialog(); toast(`${file} exported.`); note(droppedVideo); } };
  const share = async () => { try { await navigator.share({ files: [new File([make().json], file, { type: 'application/json' })], title: name }); closeDialog(); } catch (e) { if ((e as Error).name !== 'AbortError') toast('Sharing failed. Export the file instead.', { bad: true }); } };
  return <Dialog title="Export Profile"><form onSubmit={save}>
    <label className="field"><span>Profile name</span><input autoFocus required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
    <label className="field"><span>Description (optional)</span><textarea rows={3} maxLength={300} value={description} onChange={(e) => setDesc(e.target.value)} /></label>
    <label className="field"><span>Creator name (optional)</span><input maxLength={60} value={creator} onChange={(e) => setCreator(e.target.value)} /></label>
    <p className="muted">Saves as {file}. Anyone with Gatefold can import it. It holds your look only, not your music.</p>
    <footer><Button kind="quiet" icon={ClipboardCopy} disabled={!name.trim()} onClick={() => copyText(make().json, 'Profile text copied. Others can paste it into Import.')}>Copy profile text</Button>{canShare() && <Button kind="quiet" icon={Share2} onClick={share}>Share</Button>}<Button type="submit" icon={Download} disabled={!name.trim()}>Export</Button></footer></form></Dialog>;
}
export function SaveAsDialog({ initial, rename }: { initial: Profile; rename?: boolean }) {
  const [name, setName] = useState(rename ? initial.name : initial.builtin ? `My ${initial.name}` : `${initial.name} copy`), [description, setDesc] = useState(rename ? initial.description : '');
  return <Dialog title={rename ? 'Rename profile' : 'Save as a new profile'}><form onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (!n) return; if (rename) useTheme.getState().rename(initial.id, n, description.trim()); else useTheme.getState().saveAs(n, description.trim()); closeDialog(); toast(rename ? 'Profile renamed.' : `${n} saved.`); }}>
    <label className="field"><span>Name</span><input autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label><label className="field"><span>Description (optional)</span><input maxLength={300} value={description} onChange={(e) => setDesc(e.target.value)} /></label>
    <footer><Button kind="quiet" onClick={closeDialog}>Cancel</Button><Button type="submit" disabled={!name.trim()}>Save</Button></footer></form></Dialog>;
}

export function ProfilesPanel() {
  const s = useTheme(), active = activeProfile(s), edited = isEdited(s);
  const remove = (p: Profile) => openDialog(<Confirm title={`Delete ${p.name}?`} action="Delete profile" onDone={() => { const undo = s.remove(p.id); toast(`${p.name} deleted.`, { action: { label: 'Undo', run: undo } }); }}>{p.id === active.id ? 'You are using this profile. Gatefold will switch to Midnight.' : 'You can undo this for a few seconds.'}</Confirm>);
  const card = (p: Profile) => <article key={p.id} className={`profile${p.id === active.id ? ' on' : ''}`}>
    <button className="profile-pic" aria-label={`Try ${p.name}`} title="Try it" onClick={() => s.tryOn(p)}><MiniLook p={p} /></button>
    <div className="profile-text"><b>{p.name}</b><span>{p.id === active.id ? (edited ? 'In use, with unsaved changes' : 'In use') : p.description || (p.creator ? `By ${p.creator}` : 'Your profile')}</span></div>
    <Button kind="quiet" disabled={p.id === active.id && !edited} onClick={() => { s.apply(p.id); toast(`${p.name} applied.`, { action: { label: 'Undo', run: s.undoOnce } }); }}>{p.id === active.id ? 'Revert' : 'Apply'}</Button>
    <Menu icon={MoreHorizontal} label={`More for ${p.name}`} items={() => [{ label: 'Duplicate', icon: Copy, run: () => { s.duplicate(p.id); toast(`${p.name} duplicated.`); } }, { label: 'Export', icon: Download, run: () => openDialog(<ExportDialog profile={p.id === active.id ? { ...p, theme: s.theme } : p} />) },
      ...(p.builtin ? [] : [{ label: 'Rename', icon: Pencil, run: () => openDialog(<SaveAsDialog initial={p} rename />) }, 'line' as const, { label: 'Delete', icon: Trash2, danger: true, run: () => remove(p) }])]} />
  </article>;
  const all = allProfiles(s);
  return <><div className="toolbar"><Button icon={FileUp} onClick={importProfile}>Import Profile</Button><Button kind="quiet" icon={ClipboardPaste} onClick={() => openDialog(<PasteDialog />)}>Paste</Button></div>
    {s.saved.length > 0 && <><h3>Your profiles</h3>{all.filter((p) => !p.builtin).map(card)}</>}
    <h3>Starter profiles</h3>{all.filter((p) => p.builtin).map(card)}
    {s.previous.length > 0 && <><h3>Used before</h3><ul className="plain">{s.previous.map((a, i) => <li key={a.at + i}><span>{a.name} <small className="muted">{new Date(a.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span><Button kind="quiet" onClick={() => { s.restore(a); toast(`${a.name} restored as you left it.`); }}>Restore</Button></li>)}</ul></>}</>;
}
function MiniLook({ p }: { p: Profile }) {
  const c = p.theme.colors, b = p.theme.backgrounds.app;
  return <span className="minilook" style={{ background: b.base === 'gradient' ? `linear-gradient(${b.angle}deg, ${b.c1}, ${b.c2}, ${b.c3})` : b.base === 'image' && b.image ? `center/cover url("${b.image}")` : b.base === 'solid' ? b.c1 : c.background }}>
    <i style={{ background: c.sidebar }} /><i style={{ background: c.text }} /><i style={{ background: c.accent }} /><i style={{ background: c.player }}><u style={{ background: c.button }} /></i></span>;
}
