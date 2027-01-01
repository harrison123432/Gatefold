import { useState, type FormEvent } from 'react';
import type { Profile } from '../shared/types.ts';
import { api, message } from './api.ts';
import { Problem } from './kit.tsx';

export function Login({ onDone }: { onDone: (p: Profile) => void }) {
  const [joining, setJoining] = useState(false), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true); setProblem('');
    try { onDone((await api<{ profile: Profile }>('POST', joining ? '/auth/signup' : '/auth/login', body)).profile); }
    catch (x) { setProblem(message(x)); setBusy(false); }
  }
  return (
    <main className="login">
      <h1 className="brand">Matinee</h1>
      <form onSubmit={submit}>
        <h2>{joining ? 'Make your profile' : 'Log in'}</h2>
        <label>Username<input name="name" autoComplete="username" autoCapitalize="none" maxLength={30} required /></label>
        <label>Password<input name="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} minLength={joining ? 8 : undefined} required />{joining && <small>At least 8 characters.</small>}</label>
        {joining && <label>Invite code<input name="invite" autoComplete="off" autoCapitalize="none" required /><small>Ask whoever runs this library.</small></label>}
        <Problem>{problem}</Problem>
        <button className="main" disabled={busy}>{joining ? 'Make profile' : 'Log in'}</button>
        <button type="button" className="plain" onClick={() => { setJoining(!joining); setProblem(''); }}>{joining ? 'I already have a profile' : 'Make a new profile'}</button>
      </form>
    </main>
  );
}
