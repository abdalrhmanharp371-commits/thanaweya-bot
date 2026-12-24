// Health check: proves the deployment runs and that the free text model answers from this network.
const UA = 'Mozilla/5.0 (Linux; Android 13; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36';

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const started = Date.now();
  try {
    const r = await fetch('https://text.pollinations.ai/' + encodeURIComponent('قول لي في ثلاث كلمات إنك شغال'), {
      headers: { 'User-Agent': UA, 'Accept': 'text/plain' }
    });
    const body = (await r.text()).slice(0, 300);
    res.status(200).json({
      deployment: 'ok',
      model_status: r.status,
      model_ok: r.ok,
      ms: Date.now() - started,
      reply: body,
      region: process.env.VERCEL_REGION || null,
      token_set: Boolean(process.env.TELEGRAM_TOKEN)
    });
  } catch (e) {
    res.status(500).json({ deployment: 'ok', model_error: String((e && e.message) || e) });
  }
};

module.exports.config = { maxDuration: 30 };
