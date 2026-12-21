import { createHash } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from '../validation.js';

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  /** Адреси Google; тести підставляють власний сервер. */
  endpoints?: { authorization: string; token: string; keys: string };
}

const GOOGLE_ENDPOINTS = {
  authorization: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  keys: 'https://www.googleapis.com/oauth2/v3/certs',
};
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const TIMEOUT_MS = 10_000;

const tokenSchema = z.object({ id_token: z.string() });
const claimsSchema = z.object({
  sub: z.string().min(1),
  nonce: z.string(),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  email_verified: z.literal(true),
  // Лише для показу, тому непридатне значення не заважає входу.
  name: z.string().trim().min(1).max(200).optional().catch(undefined),
  picture: z.url({ protocol: /^https$/ }).max(2048).optional().catch(undefined),
});

export interface GoogleAccount {
  /** Постійний ідентифікатор акаунта Google; email може змінитися. */
  id: string;
  email: string;
  name?: string | undefined;
  picture?: string | undefined;
}

/** Authorization Code Flow із PKCE. Токени Google застосунок не зберігає. */
export function createGoogleClient({ clientId, clientSecret, ...config }: GoogleConfig) {
  const endpoints = config.endpoints ?? GOOGLE_ENDPOINTS;
  const keys = createRemoteJWKSet(new URL(endpoints.keys));

  return {
    authorizationUrl(flow: {
      redirectUri: string;
      state: string;
      nonce: string;
      verifier: string;
    }): string {
      const url = new URL(endpoints.authorization);
      url.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: flow.redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state: flow.state,
        nonce: flow.nonce,
        code_challenge: createHash('sha256').update(flow.verifier).digest('base64url'),
        code_challenge_method: 'S256',
        prompt: 'select_account',
      }).toString();
      return url.href;
    },

    /** Обмінює код на ID-токен і перевіряє його; будь-яка невідповідність — виняток. */
    async fetchAccount(flow: {
      code: string;
      redirectUri: string;
      nonce: string;
      verifier: string;
    }): Promise<GoogleAccount> {
      const response = await fetch(endpoints.token, {
        method: 'POST',
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: flow.code,
          redirect_uri: flow.redirectUri,
          client_id: clientId,
          client_secret: clientSecret,
          code_verifier: flow.verifier,
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Google відхилив код входу (HTTP ${response.status})`);

      const { id_token } = tokenSchema.parse(await response.json());
      const { payload } = await jwtVerify(id_token, keys, {
        algorithms: ['RS256'],
        issuer: ISSUERS,
        audience: clientId,
        requiredClaims: ['exp'],
      });
      const claims = claimsSchema.parse(payload);
      if (claims.nonce !== flow.nonce) throw new Error('ID-токен видано для іншого входу');
      return {
        id: claims.sub,
        email: claims.email,
        name: claims.name,
        picture: claims.picture,
      };
    },
  };
}
