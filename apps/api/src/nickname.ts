import { NICKNAME_MAX, NICKNAME_MIN } from '@nailed/contracts';
import { randomInt } from 'node:crypto';
import { ApiError } from './errors.ts';

/** Offensive wherever they appear, even inside another word. */
const ANYWHERE = [
  'cabron',
  'chingad',
  'cojones',
  'gilipoll',
  'hijoputa',
  'hijodeputa',
  'hitler',
  'malparid',
  'maricon',
  'mierda',
  'motherfuck',
  'nazi',
  'nigga',
  'nigger',
  'pendej',
  'pinga',
  'porno',
  'violador',
  'asshole',
  'bitch',
  'faggot',
  'fuck',
  'pussy',
  'rapist',
  'whore',
];

/** Only as a whole word: they are also part of harmless ones, such as "computadora". */
const WHOLE_WORDS = [
  'ano',
  'ass',
  'cock',
  'cono',
  'cunt',
  'culo',
  'dick',
  'fag',
  'gonorrea',
  'joder',
  'marica',
  'maricas',
  'pene',
  'perra',
  'polla',
  'puta',
  'putas',
  'putita',
  'puto',
  'putos',
  'rape',
  'semen',
  'sexo',
  'shit',
  'slut',
  'teta',
  'tetas',
  'verga',
  'zorra',
];

const DISGUISES: Readonly<Record<string, string>> = {
  0: 'o',
  1: 'i',
  3: 'e',
  4: 'a',
  5: 's',
  7: 't',
};

/**
 * Letters without accents, with the usual digits instead of letters undone. A number alone is only a
 * number: 455 is not a word.
 */
function simplify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[a-z0-9]*[a-z][a-z0-9]*/g, (word) =>
      word.replace(/[013457]/g, (digit) => DISGUISES[digit] ?? digit),
    );
}

function isOffensive(nickname: string): boolean {
  const simple = simplify(nickname);
  const joined = simple.replace(/[^a-z]/g, '');
  // "fuuuck" is also "fuck".
  const squeezed = joined.replace(/(.)\1+/g, '$1');
  if (ANYWHERE.some((word) => joined.includes(word) || squeezed.includes(word))) return true;
  const words = [...simple.split(/[^a-z]+/), joined, squeezed];
  return words.some((word) => WHOLE_WORDS.includes(word));
}

/** Returns the nickname as it will be shown, or fails. */
export function checkNickname(text: string): string {
  const nickname = text.normalize('NFC').trim().replace(/\s+/g, ' ');
  const { length } = [...nickname];
  // Latin letters only: similar letters of other alphabets can copy the name of another player.
  const isValid =
    length >= NICKNAME_MIN &&
    length <= NICKNAME_MAX &&
    /^[\p{Script=Latin}0-9 _.-]+$/u.test(nickname) &&
    /[\p{L}0-9]/u.test(nickname);
  if (!isValid) throw new ApiError('invalid_nickname');
  if (isOffensive(nickname)) throw new ApiError('offensive_nickname');
  return nickname;
}

/** `max` is not included. */
export const GUEST_NUMBERS = { min: 1000, max: 100_000 };

export function randomNickname(): string {
  return `Jugador ${randomInt(GUEST_NUMBERS.min, GUEST_NUMBERS.max)}`;
}
