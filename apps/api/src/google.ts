import { GOOGLE_CLIENT_ID, googleNonceText } from '@nailed/contracts';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import type { Context } from './context.ts';
import { ApiError } from './errors.ts';
import { hashToken } from './tokens.ts';

/** They are downloaded when needed, and kept for a while. */
export const GOOGLE_KEYS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/oauth2/v3/certs'),
);

/** Failures of the download, which say nothing about the credential. */
const KEY_FAILURES = ['ERR_JWKS_TIMEOUT', 'ERR_JOSE_GENERIC'];

/**
 * The identifier of an account of Google, which never changes. Google also says the email and the
 * name, but they are not read.
 */
export async function readGoogleId(
  { googleKeys, now }: Context,
  credential: string,
  sessionToken: string,
): Promise<string> {
  try {
    const { payload } = await jwtVerify(credential, googleKeys, {
      algorithms: ['RS256'],
      audience: GOOGLE_CLIENT_ID,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      requiredClaims: ['exp'],
      clockTolerance: 30,
      currentDate: now(),
    });
    // A credential from any other session does not serve here.
    if (payload.sub && payload['nonce'] === hashToken(googleNonceText(sessionToken))) {
      return payload.sub;
    }
  } catch (error) {
    if (!(error instanceof errors.JOSEError) || KEY_FAILURES.includes(error.code)) throw error;
  }
  throw new ApiError('invalid_credential');
}
