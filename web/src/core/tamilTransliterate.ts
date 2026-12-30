const OFFLINE_WORD_MAP: Record<string, string> = {
  plastic: 'பிளாஸ்டிக்',
  chair: 'சேர்',
  table: 'மேசை',
  folding: 'மடக்கும்',
  round: 'ரவுண்ட்',
  buffet: 'பஃபே',
  vip: 'VIP',
  stage: 'மேடை',
  sofa: 'சோபா',
  stool: 'ஸ்டூல்',
  tent: 'பந்தல்',
  shamiana: 'ஷாமியானா',
  carpet: 'கார்பெட்',
  fan: 'ஃபேன்',
  cooler: 'கூலர்',
  biryani: 'பிரியாணி',
  vessel: 'பாத்திரம்',
  plate: 'தட்டு',
  drum: 'டிரம்',
  gas: 'கேஸ்',
  stove: 'அடுப்பு',
  burner: 'பர்னர்',
  mic: 'மைக்',
  speaker: 'ஸ்பீக்கர்',
  light: 'லைட்',
  led: 'LED',
  focus: 'ஃபோகஸ்',
  serial: 'சீரியல்',
  dj: 'DJ',
  centering: 'சென்டரிங்',
  sheet: 'ஷீட்',
  jack: 'ஜாக்கி',
  span: 'ஸ்பான்',
  column: 'காலம்',
  beam: 'பீம்',
  box: 'பாக்ஸ்',
  pole: 'கம்பு',
  pipe: 'பைப்',
  ladder: 'ஏணி',
  mixer: 'மிக்சர்',
  vibrator: 'வைப்ரேட்டர்',
  rammer: 'ரேமர்',
  compactor: 'காம்பாக்டர்',
  cutter: 'கட்டர்',
  crane: 'கிரேன்',
  drill: 'டிரில்',
  machine: 'மெஷின்',
  breaker: 'பிரேக்கர்',
  hammer: 'ஹேமர்',
  grinder: 'கிரைண்டர்',
  welding: 'வெல்டிங்',
  pump: 'பம்ப்',
  motor: 'மோட்டார்',
  generator: 'ஜெனரேட்டர்',
  water: 'தண்ணீர்',
  small: 'சிறிய',
  big: 'பெரிய',
  steel: 'ஸ்டீல்',
  iron: 'இரும்பு',
  wood: 'மர',
  new: 'புதிய',
  set: 'செட்',
};

const ASCII_WORD_RE = /^[a-zA-Z]+$/;

/**
 * Transliterates a single Tanglish/English word to Tamil script.
 * Uses an instant offline dictionary first, then Google Input Tools when online.
 */
export async function transliterateWordToTamil(word: string): Promise<string> {
  const clean = word.trim();
  if (!clean || !ASCII_WORD_RE.test(clean)) return word;

  const dictHit = OFFLINE_WORD_MAP[clean.toLowerCase()];
  if (dictHit) return dictHit;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return word;
  }

  try {
    const url = `https://inputtools.google.com/request?text=${encodeURIComponent(
      clean
    )}&itc=ta-t-i0-und&num=1&cp=0&cs=1&ie=utf-8&oe=utf-8`;
    const res = await fetch(url);
    if (!res.ok) return word;
    const data = (await res.json()) as [string, Array<[string, string[]]>];
    if (data[0] === 'SUCCESS' && data[1]?.[0]?.[1]?.[0]) {
      return data[1][0][1][0];
    }
  } catch {
    // Offline or blocked — keep original text safely
  }
  return word;
}

/**
 * Checks whether the user just ended a Tanglish word with a space and replaces
 * that last word with its Tamil transliteration.
 */
export async function transliterateLastWordOnSpace(
  value: string
): Promise<string | null> {
  const match = value.match(/^(.*?)([a-zA-Z]+)(\s)$/);
  if (!match) return null;
  const [, prefix, word, trailingSpace] = match;
  const converted = await transliterateWordToTamil(word);
  if (converted === word) return null;
  return `${prefix}${converted}${trailingSpace}`;
}

/**
 * Returns `onChange` and `onBlur` handlers that auto-transliterate Tanglish words
 * into Tamil when `enabled` is true (on Space and when leaving the field).
 */
export function makeTamilInputHandlers(
  enabled: boolean,
  currentValue: string,
  setValue: (updater: string | ((prev: string) => string)) => void
) {
  return {
    onChange: (e: { target: { value: string } }) => {
      const next = e.target.value;
      setValue(next);
      if (enabled && next.endsWith(' ')) {
        void transliterateLastWordOnSpace(next).then((converted) => {
          if (converted) {
            setValue((curr) => (curr === next ? converted : curr));
          }
        });
      }
    },
    onBlur: () => {
      if (!enabled || !currentValue.trim()) return;
      const match = currentValue.match(/^(.*?)([a-zA-Z]+)$/);
      if (!match) return;
      const [, prefix, word] = match;
      const snapshot = currentValue;
      void transliterateWordToTamil(word).then((converted) => {
        if (converted !== word) {
          setValue((curr) => (curr === snapshot ? `${prefix}${converted}` : curr));
        }
      });
    },
  };
}
