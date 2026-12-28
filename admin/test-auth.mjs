const keys = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1,0,1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', keys.publicKey); jwk.kid = 'test-key'; jwk.alg = 'RS256';
const base64url = (bytes) => Buffer.from(bytes).toString('base64url');
export const authEnv = { ACCESS_TEAM_URL: 'https://hoshi-test.cloudflareaccess.com', ACCESS_AUD: 'test-audience', ADMIN_EMAIL: 'owner@example.com', ADMIN_ORIGIN: 'https://admin.example.com' };
export async function tokenFor(overrides = {}) {
  const header = base64url(JSON.stringify({ alg: 'RS256', kid: 'test-key' }));
  const claims = base64url(JSON.stringify({ iss: authEnv.ACCESS_TEAM_URL, aud: [authEnv.ACCESS_AUD], exp: Math.floor(Date.now() / 1000) + 300, email: authEnv.ADMIN_EMAIL, ...overrides }));
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(`${header}.${claims}`));
  return `${header}.${claims}.${base64url(signature)}`;
}
export const jwksFetch = async () => Response.json({ keys: [jwk] });
