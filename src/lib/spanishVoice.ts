// Spoken Spanish: the browser's own Spanish voice (no file, no network), for the « Espagnol » section.

let voice: SpeechSynthesisVoice | null | undefined;
const pickVoice = () => {
  if (typeof speechSynthesis === 'undefined') return null;
  const voices = speechSynthesis.getVoices();
  return voices.find((v) => v.lang === 'es-ES') ?? voices.find((v) => v.lang.startsWith('es')) ?? null;
};
if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener?.('voiceschanged', () => (voice = pickVoice()));
/** Whether this browser has a Spanish voice. */
export const canSpeak = () => (voice ??= pickVoice()) !== null;
/** Says it in Spanish (stopping what was being said); `rate` below 0.9 says it slower. */
export function speakEs(text: string, rate = 0.9) {
  if (!canSpeak()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice!.lang;
  u.voice = voice!;
  u.rate = rate;
  speechSynthesis.speak(u);
}
