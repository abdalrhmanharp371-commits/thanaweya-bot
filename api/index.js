// Telegram AI bot - Vercel serverless function
// Webhook: POST /api/index  (register it by opening /api/setup after TELEGRAM_TOKEN is set)
const crypto = require('crypto');

const UA = 'Mozilla/5.0 (Linux; Android 13; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36';
const WELCOME = 'أهلاً بيك يا عبدالرحمن 👋\nأنا بوتك، شغال ٢٤ ساعة على النت ومش محتاج موبايلك يفضل مفتوح.\nابعتلي أي سؤال وأنا أرد عليك.\n\n/start الرسالة دي\n/id رقم الشات بتاعك';

function secretFor(token) {
  return crypto.createHash('sha256').update('instinct-webhook:' + token).digest('hex').slice(0, 32);
}

function tg(token, method) {
  return 'https://api.telegram.org/bot' + token + '/' + method;
}

async function sendMessage(token, chatId, text) {
  const parts = [];
  let rest = String(text || '').trim() || '(مفيش رد)';
  while (rest.length > 3900) {
    let cut = rest.lastIndexOf('\n', 3900);
    if (cut < 1000) cut = 3900;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  parts.push(rest);
  for (const part of parts) {
    try {
      await fetch(tg(token, 'sendMessage'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text: part, disable_web_page_preview: true })
      });
    } catch (e) { /* ignore single-part failure */ }
  }
}

async function askFreeModel(prompt) {
  const url = 'https://text.pollinations.ai/' + encodeURIComponent(prompt.slice(0, 2000));
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'text/plain' } });
  if (r.status === 402) return { limited: true };
  if (!r.ok) return { error: 'model_' + r.status };
  const t = (await r.text()).trim();
  return t ? { text: t } : { error: 'empty' };
}

async function answer(prompt) {
  let out = await askFreeModel(prompt);
  if (out.limited) {
    await new Promise(function (r) { setTimeout(r, 6000); });
    out = await askFreeModel(prompt);
  }
  if (out.text) return out.text;
  if (out.limited) return 'استنى لحظة كمان شوية وابعتلي تاني 🙏';
  return 'مش قادر أوصل للموديل دلوقتي. جرب تاني بعد شوية.';
}

module.exports = async function handler(req, res) {
  const token = process.env.TELEGRAM_TOKEN;
  if (!token) {
    res.status(500).json({ ok: false, error: 'TELEGRAM_TOKEN is not set' });
    return;
  }
  if (req.method !== 'POST') {
    res.status(200).json({ ok: true, bot: 'alive', hint: 'POST the Telegram webhook here' });
    return;
  }
  if (req.headers['x-telegram-bot-api-secret-token'] !== secretFor(token)) {
    res.status(401).json({ ok: false, error: 'bad secret' });
    return;
  }
  let update = req.body;
  if (typeof update === 'string') {
    try { update = JSON.parse(update); } catch (e) { update = {}; }
  }
  const msg = update && (update.message || update.edited_message);
  if (!msg || !msg.chat) {
    res.status(200).json({ ok: true, ignored: true });
    return;
  }
  const chatId = msg.chat.id;
  const text = typeof msg.text === 'string' ? msg.text.trim() : '';
  try {
    if (!text) {
      await sendMessage(token, chatId, 'ابعتلي رسالة نصية وأنا أرد عليك.');
    } else if (text === '/start' || text.indexOf('/start@') === 0) {
      await sendMessage(token, chatId, WELCOME);
    } else if (text === '/id' || text.indexOf('/id@') === 0) {
      await sendMessage(token, chatId, 'رقم الشات: ' + chatId);
    } else {
      await sendMessage(token, chatId, await answer(text));
    }
  } catch (e) {
    await sendMessage(token, chatId, 'حصلت مشكلة صغيرة، جرب تاني.');
  }
  res.status(200).json({ ok: true });
};

module.exports.config = { maxDuration: 60 };
