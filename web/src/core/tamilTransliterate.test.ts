import { describe, expect, it } from 'vitest';
import {
  transliterateLastWordOnSpace,
  transliterateWordToTamil,
} from './tamilTransliterate';

describe('tamilTransliterate', () => {
  it('converts known Tanglish/English words using the offline dictionary', async () => {
    expect(await transliterateWordToTamil('plastic')).toBe('பிளாஸ்டிக்');
    expect(await transliterateWordToTamil('Chair')).toBe('சேர்');
    expect(await transliterateWordToTamil('CENTERING')).toBe('சென்டரிங்');
  });

  it('leaves already-Tamil words and numbers untouched', async () => {
    expect(await transliterateWordToTamil('சேர்')).toBe('சேர்');
    expect(await transliterateWordToTamil('1234')).toBe('1234');
    expect(await transliterateWordToTamil('')).toBe('');
  });

  it('transliterates the last word only when followed by a trailing space', async () => {
    expect(await transliterateLastWordOnSpace('plastic ')).toBe('பிளாஸ்டிக் ');
    expect(await transliterateLastWordOnSpace('பிளாஸ்டிக் chair ')).toBe('பிளாஸ்டிக் சேர் ');
    expect(await transliterateLastWordOnSpace('plastic')).toBeNull();
    expect(await transliterateLastWordOnSpace('123 ')).toBeNull();
  });
});
