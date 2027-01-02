import type { ErrorCode } from '@nailed/contracts';

const STATUS = {
  invalid_request: 400,
  unauthorized: 401,
  not_found: 404,
  invalid_nickname: 422,
  offensive_nickname: 422,
  unsupported_version: 409,
  already_submitted: 409,
  expired: 410,
  too_fast: 422,
  mismatch: 422,
  skin_locked: 409,
  invalid_credential: 422,
  already_linked: 409,
  rate_limited: 429,
  internal: 500,
} as const satisfies Record<ErrorCode, number>;

/** An answer that the client understands. Anything else that fails is an internal error. */
export class ApiError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode) {
    super(code);
    this.code = code;
  }

  get status() {
    return STATUS[this.code];
  }
}
