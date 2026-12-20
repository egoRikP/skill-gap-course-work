import { issueAccessToken } from '../src/auth/access-token.js';

export const jwtSecret = 'test-secret-'.repeat(4);

/** Cookie чинного access-токена користувача без проходження входу. */
export async function accessCookie(userId: number): Promise<string> {
  return `access_token=${await issueAccessToken(jwtSecret, userId)}`;
}
