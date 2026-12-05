// The kanji radicals' cards, drawn (no file, no network): a radical as the head square of its band in the owner's kanji
// table — its colour, a thick black border, its number, the radical, its other shape, its names in kana and its
// meaning in French — and, for its top cards, a scene of its own. SVGs written here, like the elements' (src/lib/elementArt.ts).

const SANS = "'Nunito Sans','Segoe UI',system-ui,sans-serif";
/** The kanji's own fonts, as the kanji cards draw them (src/lib/kanji.ts). */
const SERIF = "'Noto Serif JP','Hiragino Mincho ProN','Yu Mincho','MS Mincho','Noto Serif SC','Songti SC','SimSun',serif";

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const url = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
/** A label's size, smaller as it gets longer. */
const fit = (s: string, big: number, steps: [number, number][]) => steps.find(([n]) => s.length > n)?.[1] ?? big;

/** A radical's head square, big: the table's colour, a lighter centre, the thick border, its number, shapes and names. */
export function radicalPicture(number: number, char: string, variant: string, kana: string, meaning: string, colour: string): string {
  return url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><radialGradient id="c" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#ffffff" stop-opacity=".55"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>
<rect width="400" height="400" fill="${colour}"/>
<rect width="400" height="400" fill="url(#c)"/>
<rect x="24" y="24" width="352" height="352" fill="none" stroke="#141414" stroke-width="12"/>
<text x="52" y="82" font-family="${SANS}" font-size="38" font-weight="800" fill="#141414">${number}</text>
${variant ? `<text x="348" y="88" font-family="${SERIF}" font-size="52" font-weight="700" text-anchor="end" fill="#141414" fill-opacity=".75">${esc(variant)}</text>` : ''}
<text x="200" y="128" font-family="${SANS}" font-size="${fit(meaning, 32, [
    [18, 22],
    [12, 26],
  ])}" font-weight="700" text-anchor="middle" fill="#141414">${esc(meaning)}</text>
<text x="200" y="236" font-family="${SERIF}" font-size="168" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="#141414">${esc(char)}</text>
<text x="200" y="352" font-family="${SERIF}" font-size="${fit(kana, 32, [[7, 24]])}" font-weight="700" text-anchor="middle" fill="#141414">${esc(kana)}</text>
</svg>`);
}

/** The top cards' own scenes: the radical glowing in what it stands for. */
export type RadicalScene = 'dragon' | 'oni' | 'katana';
export function radicalScene(scene: RadicalScene, number: number, char: string, kana: string, meaning: string): string {
  const bg = { dragon: ['#1d2c66', '#04050d'], oni: ['#5c0b0b', '#0d0202'], katana: ['#22303c', '#05080b'] }[scene];
  const ink = { dragon: ['#fff6c2', '#f5c542', '#a86b12'], oni: ['#ffe2d6', '#ff5233', '#8a0d0d'], katana: ['#ffffff', '#cfdbe6', '#6b7f93'] }[scene];
  // A dragon's body winding through the clouds and its pearl; an oni's horns over its fire; a blade drawn across.
  const art = {
    dragon: `<path d="M-20 330 C 70 230, 150 390, 230 290 S 360 170, 330 70" fill="none" stroke="#f5c542" stroke-opacity=".32" stroke-width="22" stroke-linecap="round"/>
<path d="M-20 330 C 70 230, 150 390, 230 290 S 360 170, 330 70" fill="none" stroke="#fff3b0" stroke-opacity=".5" stroke-width="3" stroke-dasharray="10 14"/>
${[
  [70, 110, 46],
  [118, 96, 34],
  [292, 330, 52],
  [340, 312, 36],
]
  .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#c9d4ff" fill-opacity=".09"/>`)
  .join('')}
<circle cx="328" cy="66" r="20" fill="#fff6c2" fill-opacity=".85" filter="url(#g)"/>`,
    oni: `<path d="M118 120 L140 30 L168 112 Z M282 120 L260 30 L232 112 Z" fill="#ff5233" fill-opacity=".55" stroke="#ffd2c2" stroke-opacity=".6" stroke-width="3"/>
${[60, 130, 200, 270, 340].map((x, i) => `<path d="M${x - 34} 400 Q${x - 20} ${330 - (i % 2) * 30} ${x} ${300 - (i % 2) * 40} Q${x + 20} ${330 - (i % 2) * 30} ${x + 34} 400 Z" fill="#ff5233" fill-opacity="${0.22 + (i % 2) * 0.1}"/>`).join('')}`,
    katana: `<path d="M62 336 Q220 222 372 52" fill="none" stroke="#e8f0f7" stroke-opacity=".5" stroke-width="10" stroke-linecap="round"/>
<path d="M62 336 Q220 222 372 52" fill="none" stroke="#ffffff" stroke-opacity=".8" stroke-width="2"/>
<ellipse cx="62" cy="338" rx="22" ry="10" transform="rotate(-38 62 338)" fill="#2b2118" stroke="#c9a64a" stroke-width="3"/>
<path d="M16 380 L50 348" stroke="#3a2a1c" stroke-width="12" stroke-linecap="round"/>`,
  }[scene];
  return url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><radialGradient id="b" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></radialGradient>
<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink[0]}"/><stop offset=".5" stop-color="${ink[1]}"/><stop offset="1" stop-color="${ink[2]}"/></linearGradient>
<filter id="g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<rect width="400" height="400" fill="url(#b)"/>
${art}
<text x="36" y="64" font-family="${SANS}" font-size="40" font-weight="800" fill="${ink[1]}">${number}</text>
<text x="200" y="212" font-family="${SERIF}" font-size="190" font-weight="900" text-anchor="middle" dominant-baseline="central" fill="url(#t)" filter="url(#g)">${esc(char)}</text>
<text x="200" y="336" font-family="${SERIF}" font-size="28" font-weight="700" text-anchor="middle" fill="${ink[0]}" fill-opacity=".85">${esc(kana)}</text>
<text x="200" y="376" font-family="${SANS}" font-size="32" font-weight="800" text-anchor="middle" fill="${ink[0]}" fill-opacity=".9">${esc(meaning)}</text>
</svg>`);
}
