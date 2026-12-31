import { desktop } from '../desktop/api';

/**
 * True when Gatefold runs as its own website. Spotify only sends people back to an https address, or to 127.0.0.1 while
 * testing, so a file opened from disk or a page shown inside another site doesn't count.
 */
export const onWeb = !desktop && typeof window !== 'undefined' && window.top === window.self && (location.protocol === 'https:' || (location.protocol === 'http:' && location.hostname === '127.0.0.1'));
export const canSpotify = !!desktop || onWeb;
export const siteAddress = onWeb ? location.origin + location.pathname.replace(/index\.html$/, '') : '';

/** Lets the site be added to a home screen and open without a connection. */
export function startWeb() {
  if (!onWeb) return;
  const link = (rel: string, href: string) => { const l = document.createElement('link'); l.rel = rel; l.href = href; document.head.append(l); };
  // Without a manifest, an iPhone's home screen opens the exact address it was added from, which carries the Client ID.
  // That matters because home screen apps there don't share Safari's storage.
  if ('standalone' in navigator) { const m = document.createElement('meta'); m.name = 'apple-mobile-web-app-capable'; m.content = 'yes'; document.head.append(m); } else link('manifest', 'manifest.webmanifest');
  link('apple-touch-icon', 'apple-touch-icon.png'); link('icon', 'icon-192.png');
  void navigator.serviceWorker?.register('sw.js').catch(() => { /* Gatefold still works, but only online. */ });
}
