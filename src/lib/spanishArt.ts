// The Spanish boss's pictures, drawn here as SVGs like the kanji (src/lib/kanji.ts): no file, no network.
//   "es:perro|el|chien"   a word on a school card, its article above, its French under it
//   "es-emoji:🐕"         a thing to name, drawn by the device's emoji font
//   "es-seal:Ñ"           the guardian, la Señora Ñ: a gold letter on a red seal
//   "es-omni:Ñ"           the omni, gold on a red and yellow sun; "es-awake:¡Sobresaliente!" its second form
//   "es-heart:amor"       the mythic: the word in gold on a red heart
// The set is all in French but its Spanish (the owner's call for the section).

const SERIF = "Georgia,'Times New Roman',serif";
const EMOJI = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji','Twemoji Mozilla',sans-serif";
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">${body}</svg>`;
const url = (s: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
/** The flag's stripes: red, yellow, red. */
const STRIPES = '<rect width="400" height="22" fill="#c60b1e"/><rect y="22" width="400" height="14" fill="#ffc400"/><rect y="364" width="400" height="14" fill="#ffc400"/><rect y="378" width="400" height="22" fill="#c60b1e"/>';
/** The size a word is drawn at, by its length. */
const sizeOf = (t: string, max = 120) => Math.min(max, Math.floor(560 / Math.max(3, [...t].length)));

function word(text: string, art: string, fr: string): string {
  const size = sizeOf(text);
  return svg(`<defs><radialGradient id="p" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#f1e4c8"/></radialGradient></defs>
<rect width="400" height="400" fill="url(#p)"/>${STRIPES}
<path d="M40 268H360" stroke="#c60b1e" stroke-opacity=".25" stroke-width="2"/>
${art ? `<text x="200" y="${200 - size * 0.62}" font-family="${SERIF}" font-size="34" font-style="italic" text-anchor="middle" fill="#9a3412">${esc(art)}</text>` : ''}
<text x="200" y="${art ? 214 : 200}" font-family="${SERIF}" font-size="${size}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="#1c1917">${esc(text)}</text>
<text x="200" y="312" font-family="${SERIF}" font-size="${fr.length > 22 ? 22 : 28}" font-style="italic" text-anchor="middle" fill="#57534e">${esc(fr)}</text>`);
}

function emoji(e: string): string {
  return svg(`<defs><radialGradient id="p" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="#fff7d6"/><stop offset="1" stop-color="#f6c453"/></radialGradient></defs>
<rect width="400" height="400" fill="url(#p)"/><circle cx="200" cy="200" r="150" fill="#fff" fill-opacity=".45"/>
<text x="200" y="214" font-family="${EMOJI}" font-size="190" text-anchor="middle" dominant-baseline="central">${esc(e)}</text>`);
}

function seal(k: string): string {
  return svg(`<defs><radialGradient id="b" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#4a0b10"/><stop offset="1" stop-color="#120405"/></radialGradient></defs>
<rect width="400" height="400" fill="url(#b)"/>
<rect x="70" y="70" width="260" height="260" rx="130" fill="#c60b1e"/>
<rect x="86" y="86" width="228" height="228" rx="114" fill="none" stroke="#ffc400" stroke-opacity=".7" stroke-width="5"/>
<text x="200" y="212" font-family="${SERIF}" font-size="190" font-weight="900" text-anchor="middle" dominant-baseline="central" fill="#ffd54a">${esc(k)}</text>`);
}

function omni(text: string, awake: boolean): string {
  const size = sizeOf(text, 230);
  return svg(`<defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="${awake ? '#5a0a12' : '#1c1208'}"/><stop offset="1" stop-color="#050302"/></radialGradient>
<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#f5c542"/><stop offset="1" stop-color="#b7791f"/></linearGradient></defs>
<rect width="400" height="400" fill="url(#g)"/>
<circle cx="200" cy="200" r="${awake ? 172 : 152}" fill="#ffc400" fill-opacity="${awake ? 0.95 : 0.8}"/>
<circle cx="200" cy="200" r="${awake ? 140 : 122}" fill="#c60b1e"/>
${awake ? '<circle cx="200" cy="200" r="188" fill="none" stroke="#f5c542" stroke-width="5" stroke-dasharray="4 10"/>' : ''}
<text x="200" y="210" font-family="${SERIF}" font-size="${size}" font-weight="900" text-anchor="middle" dominant-baseline="central" fill="url(#t)" stroke="#2a1a05" stroke-width="3" paint-order="stroke">${esc(text)}</text>`);
}

function heart(text: string): string {
  return svg(`<defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#3a0610"/><stop offset="1" stop-color="#0a0203"/></radialGradient>
<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#f5c542"/><stop offset="1" stop-color="#b7791f"/></linearGradient></defs>
<rect width="400" height="400" fill="url(#g)"/>
<path d="M200 340C120 280 50 225 50 150c0-50 38-88 86-88 30 0 52 15 64 38 12-23 34-38 64-38 48 0 86 38 86 88 0 75-70 130-150 190z" fill="#c60b1e" stroke="#ffc400" stroke-width="6"/>
<text x="200" y="196" font-family="${SERIF}" font-size="${sizeOf(text, 110)}" font-weight="900" font-style="italic" text-anchor="middle" dominant-baseline="central" fill="url(#t)" stroke="#2a1a05" stroke-width="2.5" paint-order="stroke">${esc(text)}</text>`);
}

/** "es:…", "es-emoji:…" and the rest → the picture's data URL; anything else is returned as it is. */
export function esPicture(image: string): string;
export function esPicture(image: string | undefined): string | undefined;
export function esPicture(image: string | undefined) {
  const m = image?.match(/^es(?:-(emoji|seal|omni|awake|heart))?:(.*)$/s);
  if (!m) return image;
  const [, kind, rest] = m;
  if (kind === 'emoji') return url(emoji(rest));
  if (kind === 'seal') return url(seal(rest));
  if (kind === 'omni' || kind === 'awake') return url(omni(rest, kind === 'awake'));
  if (kind === 'heart') return url(heart(rest));
  const [text, art = '', fr = ''] = rest.split('|');
  return url(word(text, art, fr));
}
