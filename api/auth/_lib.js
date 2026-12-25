// Shared helpers for the Telegram login endpoints.
// It also exports a valid (404) handler so it is harmless if Vercel routes it.
const crypto = require('crypto');

const COOKIE = 'hz_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function origins() {
  return String(process.env.SITE_ORIGIN || '')
    .split(',')
    .map(function (s) { return s.trim().replace(/\/$/, ''); })
    .filter(Boolean);
}

function cors(req, res) {
  const origin = req.headers.origin || '';
  if (!origin) return true; // non-browser client (curl, server-to-server): no CORS to enforce
  const ok = origins().indexOf(origin) !== -1;
  if (ok) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  return ok;
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s) {
  return Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function sign(payloadObj, secret) {
  const body = b64url(JSON.stringify(payloadObj));
  const mac = b64url(crypto.createHmac('sha256', secret).update(body).digest());
  return body + '.' + mac;
}

function verify(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const expect = b64url(crypto.createHmac('sha256', secret).update(parts[0]).digest());
  const a = Buffer.from(expect);
  const b = Buffer.from(parts[1]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let payload;
  try { payload = JSON.parse(fromB64url(parts[0]).toString('utf8')); } catch (e) { return null; }
  if (!payload || !payload.id || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach(function (pair) {
    const i = pair.indexOf('=');
    if (i > 0) out[pair.slice(0, i).trim()] = decodeURIComponent(pair.slice(i + 1).trim());
  });
  return out;
}

function bearer(req) {
  const h = String(req.headers.authorization || '');
  return h.indexOf('Bearer ') === 0 ? h.slice(7).trim() : '';
}

function sessionFrom(req, secret) {
  const c = parseCookies(req)[COOKIE];
  if (c) {
    const p = verify(c, secret);
    if (p) return p;
  }
  const h = bearer(req);
  if (h) return verify(h, secret);
  return null;
}

function cookieHeader(token, maxAge) {
  return COOKIE + '=' + encodeURIComponent(token) + '; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=' + maxAge;
}

function publicUser(p) {
  return { id: p.id, username: p.username || null, first_name: p.first_name || null, last_name: p.last_name || null, photo_url: p.photo_url || null };
}

async function handler(req, res) {
  res.status(404).json({ ok: false, error: 'not found' });
}

module.exports = handler;
module.exports.COOKIE = COOKIE;
module.exports.MAX_AGE = MAX_AGE;
module.exports.origins = origins;
module.exports.cors = cors;
module.exports.sign = sign;
module.exports.verify = verify;
module.exports.parseCookies = parseCookies;
module.exports.sessionFrom = sessionFrom;
module.exports.cookieHeader = cookieHeader;
module.exports.publicUser = publicUser;
