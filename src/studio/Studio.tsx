import { useEffect, useState } from 'react';
import { Download, Redo2, RotateCcw, Save, Undo2 } from 'lucide-react';
import { openDialog, toast } from '../app/ui';
import type { ScreenKey } from '../theme/schema';
import { activeProfile, isEdited, useTheme } from '../theme/store';
import { Button, IconButton, Menu } from '../ui/kit';
import { BackgroundPanel, ColoursPanel, InterfacePanel, LayoutPanel, LyricsPanel, MotionPanel } from './panels';
import { Preview, type PreviewView } from './Preview';
import { ExportDialog, ProfilesPanel, SaveAsDialog, ViewTabs } from './profiles';

const TABS = { profiles: 'Profiles', colours: 'Colours', background: 'Background', motion: 'Animation', interface: 'Interface', layout: 'Sidebar and player', lyrics: 'Lyrics' } as const;
type Tab = keyof typeof TABS;
const RESET: Partial<Record<Tab, string[]>> = { colours: ['colors'], background: ['backgrounds'], motion: ['motion'], interface: ['layout', 'type'], layout: ['sidebar', 'player'], lyrics: ['lyrics'] };

export function Studio() {
  const s = useTheme(), active = activeProfile(s), edited = isEdited(s);
  const [tab, setTab] = useState<Tab>('profiles'), [view, setView] = useState<PreviewView>('app'), [screen, setScreen] = useState<ScreenKey>('app');
  useEffect(() => { if (tab === 'lyrics') setView('lyrics'); }, [tab]);
  useEffect(() => { if (tab === 'background') setView(screen === 'lyrics' ? 'lyrics' : screen === 'player' ? 'player' : 'app'); }, [screen, tab]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || (e.target as HTMLElement).matches('input:not([type=range]):not([type=checkbox]):not([type=radio]),textarea')) return; e.preventDefault(); if (e.shiftKey) s.redoOnce(); else s.undoOnce(); };
    addEventListener('keydown', f); return () => removeEventListener('keydown', f);
  }, []); // eslint-disable-line
  const reset = (keys?: string[]) => { if (keys) keys.forEach((k) => s.reset(k)); else s.reset(); const n = keys?.length ?? 1; toast(keys ? `${TABS[tab]} reset.` : `Back to ${active.name}.`, { action: { label: 'Undo', run: () => { for (let i = 0; i < n; i++) s.undoOnce(); } } }); };
  const saveAs = () => openDialog(<SaveAsDialog initial={active} />);
  return <div className="page studio">
    <header className="page-head"><div><h1>Appearance Studio</h1><p className="muted" role="status">{active.name}{edited ? ', with unsaved changes' : ''}</p></div>
      <div className="toolbar"><IconButton icon={Undo2} label="Undo" disabled={!s.undo.length} onClick={s.undoOnce} /><IconButton icon={Redo2} label="Redo" disabled={!s.redo.length} onClick={s.redoOnce} />
        <Menu className="btn quiet" label="Reset" items={() => [...(RESET[tab] ? [{ label: `Reset ${TABS[tab].toLowerCase()}`, run: () => reset(RESET[tab]) }] : []), { label: `Reset everything to ${active.name}`, disabled: !edited, run: () => reset() }]}><RotateCcw size={18} />Reset to default</Menu>
        <Button kind="quiet" icon={Download} onClick={() => openDialog(<ExportDialog profile={{ ...active, theme: s.theme }} />)}>Export Profile</Button>
        {active.builtin ? <Button icon={Save} onClick={saveAs}>Save as new</Button> : <><Button kind="quiet" onClick={saveAs}>Save as new</Button><Button icon={Save} disabled={!edited} onClick={() => { s.save(); toast(`${active.name} saved.`); }}>Save</Button></>}</div></header>
    <div className="tabs scroll" role="tablist" aria-label="Studio sections">{(Object.keys(TABS) as Tab[]).map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{TABS[k]}</button>)}</div>
    <div className="studio-body"><div className="studio-controls" role="tabpanel" aria-label={TABS[tab]}>
      {tab === 'profiles' ? <ProfilesPanel /> : tab === 'colours' ? <ColoursPanel /> : tab === 'background' ? <BackgroundPanel screen={screen} setScreen={setScreen} /> : tab === 'motion' ? <MotionPanel /> : tab === 'interface' ? <InterfacePanel /> : tab === 'layout' ? <LayoutPanel /> : <LyricsPanel />}
    </div><aside className="studio-preview" aria-label="Live preview"><ViewTabs view={view} set={setView} /><Preview theme={(s.trying ?? s).theme} view={view} /></aside></div>
  </div>;
}
