// GET /api/auth/me -> the signed-in Telegram identity, or 401.
const lib = require('./_lib');

module.exports = async function handler(req, res) {
  const allowed = lib.cors(req, res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (!allowed) { res.status(403).json({ ok: false, error: 'origin_not_allowed' }); return; }
  const secret = process.env.SESSION_SECRET;
  if (!secret) { res.status(500).json({ ok: false, error: 'server_not_configured' }); return; }
  const session = lib.sessionFrom(req, secret);
  res.setHeader('Cache-Control', 'no-store');
  if (!session) { res.status(401).json({ ok: false, signed_in: false }); return; }
  res.status(200).json({ ok: true, signed_in: true, user: lib.publicUser(session), expires_at: session.exp });
};

module.exports.config = { maxDuration: 10 };
