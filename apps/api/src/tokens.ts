import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';

/** 256 random bits: nobody can guess them. */
export function createToken(): string {
  return randomBytes(32).toString('base64url');
}

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** For a link. Short, but too many to find one by trying, and without letters that look alike. */
export function createCode(): string {
  return Array.from({ length: 10 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
}

/** The database only has the hashes. They need no salt because the tokens are random. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}

/** For values that are easy to guess, such as an address. `purpose` separates each use. */
export function keyedHash(secret: string, purpose: string, value: string): string {
  return createHmac('sha256', secret).update(`${purpose}:${value}`).digest('base64url');
}
