import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';

const CLIENT = { clientId: 'test-client', clientSecret: 'test-client-secret' };

export interface FakeAccount {
  sub: string;
  email: string;
  /** Підміна вмісту ID-токена, щоб перевірити відмову. */
  claims?: Record<string, unknown>;
  expired?: boolean;
  foreignKey?: boolean;
}

/** Локальний сервер замість Google: перевіряє PKCE й підписує справжні ID-токени. */
export async function startFakeGoogle() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const foreign = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256', use: 'sig' };
  const codes = new Map<string, { account: FakeAccount; params: URLSearchParams }>();
  let lastCode = 0;

  const server = createServer(async (req, res) => {
    const json = (status: number, body: object) =>
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    if (req.url === '/keys') return json(200, { keys: [jwk] });

    let body = '';
    for await (const chunk of req) body += chunk;
    const sent = new URLSearchParams(body);
    const code = sent.get('code') ?? '';
    const issued = codes.get(code);
    codes.delete(code);
    const verifier = sent.get('code_verifier') ?? '';
    if (
      !issued ||
      issued.params.get('code_challenge') !==
        createHash('sha256').update(verifier).digest('base64url') ||
      issued.params.get('redirect_uri') !== sent.get('redirect_uri') ||
      sent.get('client_secret') !== CLIENT.clientSecret
    ) {
      return json(400, { error: 'invalid_grant' });
    }

    const { account, params } = issued;
    const idToken = await new SignJWT({
      iss: 'https://accounts.google.com',
      aud: CLIENT.clientId,
      sub: account.sub,
      email: account.email,
      email_verified: true,
      nonce: params.get('nonce'),
      ...account.claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setExpirationTime(Math.floor(Date.now() / 1000) + (account.expired ? -60 : 3600))
      .sign(account.foreignKey ? foreign.privateKey : privateKey);
    json(200, { id_token: idToken });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    config: {
      ...CLIENT,
      endpoints: { authorization: `${base}/auth`, token: `${base}/token`, keys: `${base}/keys` },
    },
    /** Користувач погодився на сторінці Google: повертає параметри для callback. */
    approve(url: string, account: FakeAccount): string {
      const params = new URL(url).searchParams;
      const code = `code-${++lastCode}`;
      codes.set(code, { account, params });
      return `?${new URLSearchParams({ code, state: params.get('state')! })}`;
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
