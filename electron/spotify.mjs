import { createServer } from 'node:http';

/**
 * Spotify's official sign-in for desktop apps (Authorization Code with PKCE). The person signs in on Spotify's own
 * page in their normal browser, so Gatefold never sees the password. Spotify sends the browser back to this computer.
 */
export const PORT = 8974;
const page = (title, text) => `<!doctype html><meta charset="utf-8"><title>Gatefold</title><body style="font:18px system-ui;background:#121216;color:#eee;display:grid;place-content:center;height:100vh;margin:0;text-align:center"><h1>${title}</h1><p>${text}</p>`;
let running = null;

export function signIn({ clientId, challenge, state, scope }, openUrl, minutes = 5) {
  running?.();
  if (!/^[0-9a-f]{32}$/i.test(clientId) || !/^[\w-]{43}$/.test(challenge) || !/^[\w-]{16,64}$/.test(state) || !/^[a-z -]{1,600}$/.test(scope)) return Promise.reject(new Error('That Client ID should be 32 letters and numbers.'));
  return new Promise((ok, no) => {
    let redirect = '';
    const server = createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      if (u.pathname !== '/callback' || u.searchParams.get('state') !== state) { res.writeHead(404).end(); return; }
      const code = u.searchParams.get('code');
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', connection: 'close' }).end(code ? page('Spotify is connected', 'You can close this tab and go back to Gatefold.') : page("Spotify wasn't connected", 'Go back to Gatefold to try again.'));
      stop(); if (code) ok({ code, redirect }); else no(new Error("Spotify wasn't connected, because the request was turned down."));
    });
    const stop = () => { clearTimeout(timer); running = null; server.close(); };
    const timer = setTimeout(() => { stop(); no(new Error('Signing in took too long. Try again.')); }, minutes * 60_000);
    running = () => { stop(); no(new Error('Sign-in was started again.')); };
    // Spotify accepts any port on this address, so another one is fine if the usual one is busy.
    server.once('error', () => server.listen(0, '127.0.0.1'));
    server.on('listening', () => {
      redirect = `http://127.0.0.1:${server.address().port}/callback`;
      openUrl(`https://accounts.spotify.com/authorize?${new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirect, code_challenge_method: 'S256', code_challenge: challenge, state, scope })}`);
    });
    server.listen(PORT, '127.0.0.1');
  });
}
