const encoder = new TextEncoder();
const text = (body, status = 403) => new Response(body, { status, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' } });
const encoded = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => encoded(crypto.getRandomValues(new Uint8Array(32)));
const hash = async (value) => encoded(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))));
const cookie = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const getCookie = (request, name) => (request.headers.get('Cookie') || '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1) || '';
const go = (location, cookies = []) => { const headers = new Headers({ Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); cookies.forEach((value) => headers.append('Set-Cookie', value)); return new Response(null, { status: 303, headers }); };
const githubHeaders = (token) => ({ Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'User-Agent': 'Hoshi-Deco-Admin', 'X-GitHub-Api-Version': '2022-11-28' });
const ready = (env) => Boolean(env.DB && env.ADMIN_ORIGIN?.startsWith('https://') && env.ADMIN_EMAIL && /^\d+$/.test(env.GITHUB_USER_ID || '') && env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);

export async function githubAuth(request, env) {
  let stage = 'configuration';
  try {
  const url = new URL(request.url);
  if (url.origin !== env.ADMIN_ORIGIN || !ready(env)) return { response: text('Autenticación de prueba no configurada.', 503) };
  const now = Math.floor(Date.now() / 1000);
  if (url.pathname === '/auth/login' && request.method === 'GET') {
    const state = random(); const verifier = random();
    await env.DB.prepare('DELETE FROM oauth_states WHERE expires_at < ?').bind(now).run();
    await env.DB.prepare('INSERT INTO oauth_states (state_hash,verifier,expires_at) VALUES (?,?,?)').bind(await hash(state), verifier, now + 600).run();
    const auth = new URL('https://github.com/login/oauth/authorize');
    const params = { client_id: env.GITHUB_CLIENT_ID, redirect_uri: `${env.ADMIN_ORIGIN}/auth/callback`, scope: 'user:email', state, code_challenge: await hash(verifier), code_challenge_method: 'S256', allow_signup: 'false' };
    Object.entries(params).forEach(([key, value]) => auth.searchParams.set(key, value));
    return { response: go(auth.href, [cookie('__Host-hoshi_oauth', state, 600)]) };
  }
  if (url.pathname === '/auth/callback' && request.method === 'GET') {
    const state = url.searchParams.get('state') || ''; const stored = getCookie(request, '__Host-hoshi_oauth');
    if (!/^[A-Za-z0-9_-]{43}$/.test(state) || state !== stored || !url.searchParams.get('code')) return { response: text('No se pudo validar el inicio de sesión.') };
    stage = 'consume-state';
    const record = await env.DB.prepare('DELETE FROM oauth_states WHERE state_hash=? AND expires_at>=? RETURNING verifier').bind(await hash(state), now).first();
    if (!record) return { response: text('El inicio de sesión venció o ya fue utilizado.') };
    stage = 'exchange-code';
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Hoshi-Deco-Admin' }, body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code: url.searchParams.get('code'), redirect_uri: `${env.ADMIN_ORIGIN}/auth/callback`, code_verifier: record.verifier }) });
    if (!tokenResponse.ok) return { response: text('GitHub no pudo completar el acceso.') };
    const token = (await tokenResponse.json()).access_token;
    if (!token) return { response: text('GitHub no pudo completar el acceso.') };
    stage = 'verify-identity';
    const [userResponse, emailResponse] = await Promise.all([fetch('https://api.github.com/user', { headers: githubHeaders(token), redirect: 'manual', signal: AbortSignal.timeout(10000) }), fetch('https://api.github.com/user/emails?per_page=100', { headers: githubHeaders(token), redirect: 'manual', signal: AbortSignal.timeout(10000) })]);
    if (!userResponse.ok || !emailResponse.ok) return { response: text('No se pudo verificar la cuenta.') };
    const user = await userResponse.json(); const emails = await emailResponse.json();
    if (String(user.id) !== env.GITHUB_USER_ID) return { response: text('La cuenta de GitHub no está autorizada.') };
    if (!Array.isArray(emails) || !emails.some((item) => item.verified === true && typeof item.email === 'string' && item.email.toLowerCase() === env.ADMIN_EMAIL.toLowerCase())) return { response: text('No se encontró el correo autorizado como verificado en GitHub.') };
    stage = 'create-session';
    const session = random();
    await env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').bind(now).run();
    await env.DB.prepare('INSERT INTO admin_sessions (session_hash,expires_at) VALUES (?,?)').bind(await hash(session), now + 28800).run();
    return { response: go('/', [cookie('__Host-hoshi_oauth', '', 0), cookie('__Host-hoshi_session', session, 28800)]) };
  }
  const session = getCookie(request, '__Host-hoshi_session');
  if (!/^[A-Za-z0-9_-]{43}$/.test(session)) return { authenticated: false };
  const record = await env.DB.prepare('SELECT session_hash FROM admin_sessions WHERE session_hash=? AND expires_at>=?').bind(await hash(session), now).first();
  if (!record) return { authenticated: false };
  if (url.pathname === '/auth/logout' && request.method === 'POST') {
    if (request.headers.get('Origin') !== env.ADMIN_ORIGIN) return { response: text('Origen no autorizado.') };
    await env.DB.prepare('DELETE FROM admin_sessions WHERE session_hash=?').bind(await hash(session)).run();
    return { response: go('/', [cookie('__Host-hoshi_session', '', 0)]) };
  }
  return { authenticated: true };
  } catch (error) {
    console.error('GitHub authentication failed at', stage, 'error type:', error?.name || 'unknown');
    return { response: text('No se pudo verificar el acceso.', 503) };
  }
}
