// Open this page once, after TELEGRAM_TOKEN is set in Vercel, to register the webhook.
const crypto = require('crypto');

function secretFor(token) {
  return crypto.createHash('sha256').update('instinct-webhook:' + token).digest('hex').slice(0, 32);
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const token = process.env.TELEGRAM_TOKEN;
  if (!token) {
    res.status(500).send('TELEGRAM_TOKEN مش موجود.\nحطه في Vercel: Settings → Environment Variables → Name: TELEGRAM_TOKEN → وبعدين اعمل Redeploy.');
    return;
  }
  const host = req.headers['x-forwarded-host'] || req.headers.host || process.env.VERCEL_URL || '';
  const base = 'https://' + host;
  const webhookUrl = base + '/api/index';
  const lines = [];
  try {
    const me = await fetch('https://api.telegram.org/bot' + token + '/getMe').then(function (r) { return r.json(); });
    if (me && me.ok) lines.push('البوت: @' + me.result.username + ' (' + me.result.first_name + ')');
    else lines.push('getMe فشل: ' + JSON.stringify(me));
    const set = await fetch('https://api.telegram.org/bot' + token + '/setWebhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: secretFor(token),
        allowed_updates: ['message', 'edited_message'],
        drop_pending_updates: true,
        max_connections: 1
      })
    }).then(function (r) { return r.json(); });
    lines.push(set && set.ok ? 'تم تسجيل الويبهوك ✅' : 'setWebhook فشل: ' + JSON.stringify(set));
    const info = await fetch('https://api.telegram.org/bot' + token + '/getWebhookInfo').then(function (r) { return r.json(); });
    if (info && info.ok) {
      lines.push('العنوان المسجل: ' + (info.result.url || '(فاضي)'));
      lines.push('رسايل مستنية: ' + info.result.pending_update_count);
      if (info.result.last_error_message) lines.push('آخر خطأ: ' + info.result.last_error_message);
    }
    lines.push('الموقع: ' + base);
    res.status(200).send(lines.join('\n'));
  } catch (e) {
    res.status(500).send('خطأ: ' + (e && e.message));
  }
};

module.exports.config = { maxDuration: 30 };
