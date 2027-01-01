import { createHash, randomBytes } from 'node:crypto';

/** `<session id>.<secret>`; only the SHA-256 of the secret is stored. */
export interface RefreshToken {
  sessionId: string;
  secretHash: Buffer;
}

const FORMAT = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/;

// The secret is 256 random bits, so a plain fast hash is sufficient here.
const hashSecret = (secret: string): Buffer => createHash('sha256').update(secret).digest();

export function newRefreshSecret(): { secret: string; secretHash: Buffer } {
  const secret = randomBytes(32).toString('base64url');
  return { secret, secretHash: hashSecret(secret) };
}

export function parseRefreshToken(token: string): RefreshToken | null {
  const match = FORMAT.exec(token);
  return match ? { sessionId: match[1]!, secretHash: hashSecret(match[2]!) } : null;
}
