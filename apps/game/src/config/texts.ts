import { EN } from './texts/en.ts';
import { ES, type Texts } from './texts/es.ts';

const LANGUAGES = { es: ES, en: EN };

export type Language = keyof typeof LANGUAGES;

/** In their own language, for the players who do not understand the current one. */
export const LANGUAGE_NAMES: Record<Language, string> = { es: 'Español', en: 'English' };

/** The ones of the current language. Read them when drawing: they change with `setLanguage`. */
export let TEXTS: Texts = ES;

export function setLanguage(language: Language): void {
  TEXTS = LANGUAGES[language];
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(LANGUAGES, value);
}

/** From the languages of the device, in order of preference. English if none is available. */
export function chooseLanguage(preferred: readonly string[]): Language {
  const codes = preferred.map((tag) => tag.toLowerCase().split('-')[0]);
  return codes.find(isLanguage) ?? 'en';
}
