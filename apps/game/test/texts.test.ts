import { afterEach, describe, expect, it } from 'vitest';
import { chooseLanguage, isLanguage, setLanguage, TEXTS } from '../src/config/texts.ts';
import { EN } from '../src/config/texts/en.ts';
import { ES } from '../src/config/texts/es.ts';

afterEach(() => setLanguage('es'));

/** Every text by its name. Functions are called with numbers that are easy to find. */
function flatten(value: unknown, name = ''): [string, string][] {
  if (typeof value === 'function') return [[name, String(value(3, 4))]];
  if (typeof value !== 'object' || value === null) return [[name, String(value)]];
  return Object.entries(value).flatMap(([key, item]) => flatten(item, `${name}.${key}`));
}

describe('texts', () => {
  const spanish = new Map(flatten(ES));
  const english = flatten(EN);

  it('exist in both languages, with the same data', () => {
    expect(english.map(([name]) => name).sort()).toEqual([...spanish.keys()].sort());
    const numbers = (text = '') => (text.match(/\d+/g) ?? []).sort();
    for (const [name, text] of english) {
      expect(text.trim(), name).not.toBe('');
      expect(numbers(text), name).toEqual(numbers(spanish.get(name)));
    }
  });

  it('are not forgotten in Spanish', () => {
    for (const [name, text] of english) expect(text, name).not.toMatch(/[áéíóúñ¡¿]/i);
  });

  it('change with the language', () => {
    expect(TEXTS.play).toBe('Jugar');
    setLanguage('en');
    expect(TEXTS.play).toBe('Play');
    expect(TEXTS.day(Date.UTC(2026, 11, 31, 23, 59))).toBe('December 31');
    setLanguage('es');
    expect(TEXTS.day(Date.UTC(2026, 11, 31, 23, 59))).toBe('31 de diciembre');
  });
});

describe('language of the device', () => {
  it.each([
    [['es-MX', 'en-US'], 'es'],
    [['ES'], 'es'],
    [['en-GB', 'es'], 'en'],
    // The first one that the game knows.
    [['fr-FR', 'es-ES', 'en'], 'es'],
    [['de'], 'en'],
    [[], 'en'],
  ])('%j is %s', (preferred, language) => {
    expect(chooseLanguage(preferred)).toBe(language);
  });

  it('only accepts the ones that exist', () => {
    expect([isLanguage('en'), isLanguage('fr'), isLanguage('toString'), isLanguage(1)]).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });
});
