// The periodic table's cards, drawn (no file, no network): an element's box as the owner's picture draws it — its
// category's colour, its number, its symbol and its French name — and, for its top cards, a scene of its own.
// SVGs written here, like the kanji's (src/lib/kanji.ts).

const SANS = "'Nunito Sans','Segoe UI',system-ui,sans-serif";

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const url = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** A box of the table, big: the category's colour, a lighter centre, the number, the symbol and the name. */
export function elementPicture(number: number, symbol: string, name: string, colour: string): string {
  const size = symbol.length === 1 ? 190 : 160;
  return url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><radialGradient id="c" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#ffffff" stop-opacity=".55"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>
<rect width="400" height="400" fill="${colour}"/>
<rect width="400" height="400" fill="url(#c)"/>
<rect x="22" y="22" width="356" height="356" fill="none" stroke="#1b1530" stroke-opacity=".7" stroke-width="6"/>
<text x="200" y="88" font-family="${SANS}" font-size="${name.length > 11 ? 30 : 38}" font-weight="700" text-anchor="middle" fill="#1b1530">${esc(name)}</text>
<text x="200" y="138" font-family="${SANS}" font-size="44" font-weight="800" text-anchor="middle" fill="#1b1530">${number}</text>
<text x="200" y="300" font-family="${SANS}" font-size="${size}" font-weight="800" text-anchor="middle" fill="#1b1530">${esc(symbol)}</text>
</svg>`);
}

/** The top cards' own scenes: the element's symbol glowing in what it's famous for. */
export type ElementScene = 'diamond' | 'gold' | 'reactor';
export function elementScene(scene: ElementScene, number: number, symbol: string, name: string): string {
  const bg = { diamond: ['#1e3a5f', '#04070d'], gold: ['#5c3d06', '#120a01'], reactor: ['#0f3d1a', '#020803'] }[scene];
  const ink = { diamond: ['#ffffff', '#bfe9ff', '#5fb4e8'], gold: ['#fff6c2', '#f5c542', '#a86b12'], reactor: ['#eaffd0', '#7dff5a', '#1f9e2c'] }[scene];
  // A cut gem behind the carbon; bars of gold; the rings of a reactor's glow.
  const art = {
    diamond: `<polygon points="200,40 330,140 200,350 70,140" fill="#bfe9ff" fill-opacity=".14" stroke="#e6f7ff" stroke-opacity=".7" stroke-width="4"/>
<path d="M70 140H330M140 140L200 40L260 140M140 140L200 350L260 140" fill="none" stroke="#e6f7ff" stroke-opacity=".45" stroke-width="3"/>`,
    gold: [0, 1, 2]
      .map((i) => `<polygon points="${70 + i * 90},${330 - (i % 2) * 18} ${100 + i * 90},${290 - (i % 2) * 18} ${170 + i * 90},${290 - (i % 2) * 18} ${200 + i * 90},${330 - (i % 2) * 18}" fill="#f5c542" fill-opacity=".55" stroke="#fff3b0" stroke-opacity=".6" stroke-width="3"/>`)
      .join(''),
    reactor: [60, 110, 160].map((r, i) => `<circle cx="200" cy="200" r="${r}" fill="none" stroke="#7dff5a" stroke-opacity="${0.5 - i * 0.13}" stroke-width="${6 - i * 1.5}"/>`).join(''),
  }[scene];
  return url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><radialGradient id="b" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></radialGradient>
<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink[0]}"/><stop offset=".5" stop-color="${ink[1]}"/><stop offset="1" stop-color="${ink[2]}"/></linearGradient>
<filter id="g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<rect width="400" height="400" fill="url(#b)"/>
${art}
<text x="36" y="64" font-family="${SANS}" font-size="40" font-weight="800" fill="${ink[1]}">${number}</text>
<text x="200" y="232" font-family="${SANS}" font-size="${symbol.length === 1 ? 200 : 165}" font-weight="900" text-anchor="middle" dominant-baseline="central" fill="url(#t)" filter="url(#g)">${esc(symbol)}</text>
<text x="200" y="372" font-family="${SANS}" font-size="34" font-weight="800" text-anchor="middle" fill="${ink[0]}" fill-opacity=".9">${esc(name)}</text>
</svg>`);
}
