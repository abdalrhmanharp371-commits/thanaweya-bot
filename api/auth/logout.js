// POST /api/auth/logout -> clears the session cookie.
const lib = require('./_lib');

module.exports = async function handler(req, res) {
  const allowed = lib.cors(req, res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (!allowed) { res.status(403).json({ ok: false, error: 'origin_not_allowed' }); return; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method_not_allowed' }); return; }
  res.setHeader('Set-Cookie', lib.cookieHeader('', 0));
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true, signed_in: false });
};

module.exports.config = { maxDuration: 10 };
