import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Library, Profile } from '../shared/types.ts';
import { episodesOf } from '../shared/watching.ts';
import { api, message } from './api.ts';
import { Home } from './Home.tsx';
import { Problem } from './kit.tsx';
import { Login } from './Login.tsx';
import { Film, Show } from './Title.tsx';
import { Upload } from './Upload.tsx';
import { useUploads } from './uploads.ts';
import { Watch } from './Watch.tsx';
import './styles.css';

const readRoute = () => {
  const [, page = '', rest = ''] = location.hash.split('/');
  let arg = rest;
  try { arg = decodeURIComponent(rest); } catch { /* a mistyped address */ }
  return { page, arg };
};

function App() {
  const [me, setMe] = useState<Profile | null | undefined>(undefined);
  const [library, setLibrary] = useState<Library | null>(null), [problem, setProblem] = useState('');
  const [route, setRoute] = useState(readRoute);
  const uploading = useUploads().some((j) => j.state === 'uploading' || j.state === 'waiting');

  const refresh = useCallback(() => { api<Library>('GET', '/library').then((l) => { setLibrary(l); setProblem(''); }, (e) => setProblem(message(e))); }, []);
  const check = useCallback(() => { setProblem(''); api<{ profile: Profile | null }>('GET', '/auth/me').then((r) => setMe(r.profile), (e) => setProblem(message(e))); }, []);

  useEffect(() => {
    check();
    const moved = () => { setRoute(readRoute()); scrollTo(0, 0); }, out = () => { setMe(null); setLibrary(null); };
    addEventListener('hashchange', moved); addEventListener('logged-out', out);
    return () => { removeEventListener('hashchange', moved); removeEventListener('logged-out', out); };
  }, [check]);

  const watching = route.page === 'watch';
  useEffect(() => {
    if (!me || watching) return;
    refresh();
    const back = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', back); addEventListener('library-changed', refresh);
    return () => { document.removeEventListener('visibilitychange', back); removeEventListener('library-changed', refresh); };
  }, [me, watching, route, refresh]);

  if (me === undefined) return problem ? <main className="login"><Problem>{problem}</Problem><button onClick={check}>Try again</button></main> : null;
  if (!me) return <Login onDone={setMe} />;
  if (watching) return <Watch id={route.arg} />;

  const items = library?.items ?? [];
  const film = route.page === 'film' ? items.find((i) => i.id === route.arg) : undefined;
  const show = route.page === 'show' && episodesOf(items, route.arg).length > 0;
  async function logOut() { await api('POST', '/auth/logout').catch(() => undefined); location.hash = '/'; setMe(null); setLibrary(null); }
  return (
    <>
      <header className="top">
        <a className="brand" href="#/">Matinee</a>
        <nav><a href="#/upload">{uploading ? 'Uploading…' : 'Add videos'}</a><span>{me.name}</span><button className="plain" onClick={() => void logOut()}>Log out</button></nav>
      </header>
      <main className="page">
        <Problem>{problem}</Problem>
        {library && (route.page === 'upload' ? <Upload library={library} />
          : film ? <Film item={film} refresh={refresh} />
          : show ? <Show title={route.arg} items={items} refresh={refresh} />
          : <Home items={items} refresh={refresh} />)}
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
