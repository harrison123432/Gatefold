/** Cover art for the built-in albums, drawn as SVG. */
const svg = (body: string) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">${body}</svg>`);
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const lg = (id: string, a: string, b: string, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

const glasshouse = svg(`<defs>${lg('s', '#f2c9b5', '#7fb0a4')}${lg('g', '#d8efe2', '#4f8d80')}<clipPath id="c"><path d="M120 600V330a180 180 0 0 1 360 0v270z"/></clipPath></defs>
<rect width="600" height="600" fill="url(#s)"/><circle cx="440" cy="150" r="62" fill="#fff1df"/>
<path d="M0 470q150-60 300-20t300-30v180H0z" fill="#3f7468"/>
<g clip-path="url(#c)"><rect x="120" y="140" width="360" height="460" fill="url(#g)"/>
${range(7).map((i) => { const x = 150 + i * 50, h = 190 + ((i * 67) % 150); return `<path d="M${x} 610C${x - 4} ${600 - h * 0.5} ${x + 8} ${600 - h * 0.7} ${x + (i % 2 ? 26 : -22)} ${600 - h}" stroke="#17493f" stroke-width="7" fill="none"/>${range(5).map((k) => { const y = 580 - (h * (k + 0.6)) / 5; return `<ellipse cx="${x + (k % 2 ? 24 : -24)}" cy="${y}" rx="30" ry="11" transform="rotate(${k % 2 ? -32 : 32} ${x + (k % 2 ? 24 : -24)} ${y})" fill="${['#1f5c4e', '#2c7561', '#174a3f'][(i + k) % 3]}"/>`; }).join('')}`; }).join('')}
<path d="M120 140h150L160 600h-40z" fill="#fff" opacity=".2"/></g>
<g fill="none" stroke="#fbf4ea" stroke-width="7"><path d="M120 600V330a180 180 0 0 1 360 0v270M300 150v450M120 330h360M120 460h360"/><path d="M210 600V330q0-110 90-180q90 70 90 180v270" stroke-width="5"/></g>`);

const ferry = svg(`<defs>${lg('s', '#0c1440', '#c2456b')}${lg('w', '#7b2f63', '#0a0f30')}</defs>
<rect width="600" height="370" fill="url(#s)"/><circle cx="300" cy="300" r="118" fill="#ffb36b"/><rect y="365" width="600" height="235" fill="url(#w)"/>
${range(11).map((i) => `<rect x="${300 - (112 - i * 8)}" y="${376 + i * 20}" width="${(112 - i * 8) * 2}" height="${9 - i * 0.6}" rx="4" fill="#ffb36b" opacity="${0.85 - i * 0.07}"/>`).join('')}
<path d="M128 330h330l-34 48H160z" fill="#0a0d26"/><path d="M178 288h232v42H178zM214 254h150v34H214z" fill="#12173d"/><path d="M318 206h34v48h-34z" fill="#e8506a"/><path d="M318 216h34v10h-34z" fill="#ffe4c4"/>
${range(8).map((i) => `<rect x="${192 + i * 27}" y="300" width="15" height="13" rx="2" fill="#ffd98f"/>`).join('')}${range(5).map((i) => `<rect x="${226 + i * 27}" y="264" width="15" height="12" rx="2" fill="#ffd98f"/>`).join('')}
<path d="M335 200q-50-26-22-60t-30-58" stroke="#f3a3a8" stroke-width="13" stroke-linecap="round" fill="none" opacity=".55"/>`);

const radio = svg(`<defs>${lg('s', '#2b1b4d', '#ef7a5a')}</defs><rect width="600" height="600" fill="url(#s)"/>
${range(7).map((i) => `<circle cx="300" cy="200" r="${50 + i * 52}" fill="none" stroke="#ffd7a8" stroke-width="${9 - i}" opacity="${0.95 - i * 0.12}"/>`).join('')}
<path d="M0 500l90-46 120 38 110-60 130 54 150-40v154H0z" fill="#1a1030"/>
<g stroke="#120a24" fill="none" stroke-width="9"><path d="M300 200L232 560M300 200l68 360M284 290h32M272 350h56M260 416h80M247 486h106"/><path d="M284 290l44 60-68 66 93 70M316 290l-44 60 68 66-93 70" stroke-width="5"/></g>
<circle cx="300" cy="196" r="17" fill="#ff4f4f"/><circle cx="300" cy="196" r="7" fill="#fff0e0"/>
<g fill="#ffcf7d">${range(9).map((i) => `<rect x="${24 + i * 64 + (i > 4 ? 30 : 0)}" y="${548 + (i % 3) * 12}" width="12" height="9"/>`).join('')}</g>`);

const orchard = svg(`<rect width="600" height="600" fill="#e9dcc7"/><circle cx="150" cy="130" r="66" fill="#f26b3a"/>
${[[40, 250, 130, '#b9ac9b', '#8f8478'], [190, 180, 150, '#cfc3b2', '#9c9082'], [370, 290, 180, '#a89c8d', '#7b7067']].map(([x, y, w, a, b]) => `<rect x="${x}" y="${y}" width="${w}" height="460" fill="${a}"/><rect x="${x}" y="${y}" width="${Number(w) * 0.36}" height="460" fill="${b}"/>${range(8).map((r) => range(2).map((c) => `<rect x="${Number(x) + Number(w) * (0.47 + c * 0.25)}" y="${Number(y) + 34 + r * 48}" width="${Number(w) * 0.15}" height="26" fill="${(r * 3 + c + Number(x)) % 5 === 0 ? '#ffd27a' : '#5f574f'}"/>`).join('')).join('')}`).join('')}
${[[105, 250, 58], [265, 180, 76], [430, 290, 56], [505, 290, 44]].map(([x, y, r]) => `<rect x="${x - 5}" y="${y - r * 0.8}" width="10" height="${r * 0.8}" fill="#4a3428"/><circle cx="${x}" cy="${y - r * 1.25}" r="${r}" fill="#2f6b4a"/><path d="M${x - r} ${y - r * 1.25}a${r} ${r} 0 0 0 ${r * 2} 0q-${r} ${r * 0.7}-${r * 2} 0" fill="#1f4f37"/>${range(6).map((i) => `<circle cx="${x + Math.cos(i * 2.4) * r * 0.58}" cy="${y - r * 1.25 + Math.sin(i * 2.4) * r * 0.55}" r="${r * 0.13}" fill="#ff8a3c"/>`).join('')}`).join('')}`);

const copper = svg(`<defs>${lg('s', '#10201f', '#1f3b39')}${lg('d', '#ffb98a', '#8f3b1c')}</defs><rect width="600" height="600" fill="url(#s)"/>
${range(17).map((i) => { const x = 18 + i * 35, y = (i * 137) % 330, h = 130 + ((i * 89) % 210); return `<rect x="${x}" y="${y}" width="${i % 3 ? 11 : 19}" height="${h}" rx="9" fill="url(#d)" opacity="${0.55 + (i % 4) * 0.15}"/>`; }).join('')}
${range(5).map((i) => `<ellipse cx="${90 + i * 108}" cy="${540 + (i % 2) * 20}" rx="${66 - (i % 3) * 14}" ry="11" fill="none" stroke="#f0935c" stroke-width="4" opacity=".75"/>`).join('')}`);

const comet = svg(`<defs>${lg('s', '#111a3a', '#5a6ea8')}${lg('t', '#fff7da', '#5a6ea8', 1, -1)}</defs><rect width="600" height="600" fill="url(#s)"/>
${range(46).map((i) => `<circle cx="${(i * 211) % 600}" cy="${(i * 127) % 430}" r="${1.4 + (i % 4) * 0.8}" fill="#fff" opacity="${0.35 + (i % 5) * 0.13}"/>`).join('')}
<path d="M196 392Q330 230 596 40Q420 260 236 426z" fill="#fff1c2" opacity=".28"/><path d="M200 396Q340 250 560 90Q390 270 230 420z" fill="#ffe9a8" opacity=".6"/>
<circle cx="212" cy="410" r="35" fill="#fff8e2"/><circle cx="205" cy="417" r="35" fill="#ffd36e" opacity=".55"/>
<path d="M0 520q170-70 330-24t270-28v132H0z" fill="#0c1228"/><path d="M430 494l9-42 9 42M426 494h26" stroke="#0c1228" stroke-width="8"/>`);

export const covers = { glasshouse, ferry, radio, orchard, copper, comet };
