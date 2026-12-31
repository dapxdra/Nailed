import { describe, expect, it } from 'vitest';
import { periodOf } from '../src/leaderboard.ts';
import { checkNickname, GUEST_NUMBERS, randomNickname } from '../src/nickname.ts';

describe('nicknames', () => {
  it.each([
    'Ana',
    'Íñigo_99',
    'La Computadora',
    'Cassandra',
    'Diputada',
    'Coco',
    'x-X.Leo.X-x',
    'Ñandú 7',
  ])('accepts %s', (nickname) => expect(checkNickname(nickname)).toBe(nickname));

  it.each([
    '',
    'ab',
    '   a   ',
    'x'.repeat(17),
    '<b>Ana</b>',
    'Ana\u202Eana',
    '···',
    'Аna',
    '🙂🙂🙂',
    '...',
  ])('rejects %j', (nickname) => expect(() => checkNickname(nickname)).toThrow('invalid_nickname'));

  it.each([
    'puta',
    'P.U.T.A',
    'Gran puta',
    'm1erda',
    'MIÉRDA',
    'fuuuck',
    'xXfuckXx',
    'Sh1t',
    'h1tl3r',
  ])('does not allow %s', (nickname) =>
    expect(() => checkNickname(nickname)).toThrow('offensive_nickname'),
  );

  it('allows every one that it can create', () => {
    expect(randomNickname()).toMatch(/^Jugador \d{4,5}$/);
    for (let i = GUEST_NUMBERS.min; i < GUEST_NUMBERS.max; i++) checkNickname(`Jugador ${i}`);
  });
});

describe('periods', () => {
  it.each([
    ['2026-06-15T00:00:00Z', '2026-06-15'],
    ['2026-06-21T23:59:59Z', '2026-06-15'],
    ['2026-06-22T00:00:00Z', '2026-06-22'],
    ['2027-01-01T12:00:00Z', '2026-12-28'],
  ])('the week of %s starts on %s', (date, monday) => {
    expect(periodOf('weekly', new Date(date))).toBe(monday);
  });
});
