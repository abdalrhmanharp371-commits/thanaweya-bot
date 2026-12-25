// POST /api/auth/telegram
// Body: the object Telegram's Login Widget gives the page (id, first_name, last_name?, username?,
// photo_url?, auth_date, hash). Verifies the Telegram signature with the bot token, then issues a session.
const crypto = require('crypto');
const lib = require('./_lib');

const MAX_AGE_SECONDS = 86400;

function dataCheckString(fields) {
  return Object.keys(fields)
    .filter(function (k) { return k !== 'hash' && fields[k] !== undefined && fields[k] !== null && fields[k] !== ''; })
    .sort()
    .map(function (k) { return k + '=' + fields[k]; })
    .join('\n');
}

module.exports = async function handler(req, res) {
  const allowed = lib.cors(req, res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (!allowed) { res.status(403).json({ ok: false, error: 'origin_not_allowed' }); return; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method_not_allowed' }); return; }

  const token = process.env.TELEGRAM_TOKEN;
  const secret = process.env.SESSION_SECRET;
  if (!token || !secret) { res.status(500).json({ ok: false, error: 'server_not_configured' }); return; }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== 'object') { res.status(400).json({ ok: false, error: 'bad_body' }); return; }

  const fields = {};
  ['id', 'first_name', 'last_name', 'username', 'photo_url', 'auth_date', 'hash'].forEach(function (k) {
    if (body[k] !== undefined && body[k] !== null && String(body[k]) !== '') fields[k] = String(body[k]);
  });

  if (!fields.id || !fields.auth_date || !fields.hash) { res.status(400).json({ ok: false, error: 'missing_fields' }); return; }
  if (!/^\d{1,20}$/.test(fields.id)) { res.status(400).json({ ok: false, error: 'bad_id' }); return; }

  const authDate = parseInt(fields.auth_date, 10);
  const now = Math.floor(Date.now() / 1000);
  if (!authDate || Math.abs(now - authDate) > MAX_AGE_SECONDS) { res.status(401).json({ ok: false, error: 'stale_login' }); return; }

  const secretKey = crypto.createHash('sha256').update(token).digest();
  const expected = crypto.createHmac('sha256', secretKey).update(dataCheckString(fields)).digest('hex');
  const got = Buffer.from(fields.hash, 'hex');
  const want = Buffer.from(expected, 'hex');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
    res.status(401).json({ ok: false, error: 'bad_signature' });
    return;
  }

  const user = {
    id: fields.id,
    username: fields.username || null,
    first_name: fields.first_name || null,
    last_name: fields.last_name || null,
    photo_url: fields.photo_url || null
  };
  const session = lib.sign({
    id: user.id,
    username: user.username,
    first_name: user.first_name,
    last_name: user.last_name,
    photo_url: user.photo_url,
    iat: now,
    exp: now + lib.MAX_AGE
  }, secret);

  res.setHeader('Set-Cookie', lib.cookieHeader(session, lib.MAX_AGE));
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true, user: user, token: session, expires_in: lib.MAX_AGE });
};

module.exports.config = { maxDuration: 15 };
