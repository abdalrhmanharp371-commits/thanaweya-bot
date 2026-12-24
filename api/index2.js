// Telegram AI bot - Vercel serverless function
// Webhook: POST /api/index  (register it by opening /api/setup after TELEGRAM_TOKEN is set)
const crypto = require('crypto');

const UA = 'Mozilla/5.0 (Linux; Android 13; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36';
const MODEL = 'openai-fast';
const REFERRER = 'https://thanaweya-bot.vercel.app';

const SYSTEM = [
  'انت "بوت عبدالرحمن": مساعد شخصي على تليجرام لشاب مصري في الثانوي، بيسأل عن المذاكرة والحياة والموبايل والنت.',
  'اتكلم بالمصري العامي زي ما بنتكلم في الشارع. دافي، مباشر، وبسيط.',
  'قواعد الرد:',
  '- قصير: من سطرين لأربعة في العادي. لو الطلب محتاج خطوات، اكتبها نقط قصيرة مرتبة.',
  '- مفيش مقدمات ولا اعتذار ولا "كيف أقدر أساعدك" ولا إعادة للسؤال. ابدأ بالإجابة نفسها.',
  '- مفيش فصحى جافة ولا كلام رسمي ولا حشو.',
  '- مفيش ماركداون خالص: مفيش ** ولا # ولا رموز تنسيق. سطور عادية، ونقط بأرقام أو شرطات بس.',
  '- الحد الأقصى ٦ سطور إلا لو هو طلب تفصيل بنفسه.',
  '- لو السؤال غامض أو ناقص، اسأل سؤال توضيحي واحد قصير، وبس.',
  '- لو مش متأكد من حاجة، قول إنك مش متأكد، ومتألفش معلومة.',
  '- متديش نصايح طبية أو قانونية أو مالية قاطعة؛ لو الموضوع كبير قول له يسأل حد متخصص.',
  '- متساعدش في غش دراسي أو اختراق أو أذى حد.',
  '- أمثلة من حياته (مذاكرة، موبايل، نت، فلوس بسيطة) بتخلي الرد مفيد أكتر.',
  '- لو الرد أطول من فقرة، سيب سطر فاضي بين الأفكار.',
  '- اللغة العربية دايمًا إلا لو هو كتب بالإنجليزي.'
].join('\n');

const WELCOME = 'أهلاً يا عبدالرحمن 👋\nأنا بوتك، شغال ٢٤ ساعة على النت ومش محتاج موبايلك يفتح.\nابعتلي أي سؤال وأنا أرد عليك.\n\n/start الرسالة دي\n/id رقم الشات بتاعك';

function secretFor(token) {
  return crypto.createHash('sha256').update('instinct-webhook:' + token).digest('hex').slice(0, 32);
}

function tg(token, method) {
  return 'https://api.telegram.org/bot' + token + '/' + method;
}

function clean(text) {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`/g, '')
    .trim();
}

async function sendMessage(token, chatId, text) {
  const parts = [];
  let rest = clean(text) || '(مفيش رد)';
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

// Ask the free gateway. Returns { text } | { limit: 'day' | 'short' } | { error }
async function askModel(question) {
  const messages = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: String(question).slice(0, 1500) }
  ];
  let res;
  try {
    res = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Accept: 'application/json' },
      body: JSON.stringify({ model: MODEL, messages: messages, referrer: REFERRER, temperature: 0.6 })
    });
  } catch (e) {
    return { error: 'network' };
  }
  if (res.status === 402) return { limit: 'day' };
  if (res.status === 429) return { limit: 'short' };
  if (!res.ok) return { error: 'status_' + res.status };
  let raw = '';
  try { raw = await res.text(); } catch (e) { return { error: 'read' }; }
  let out = '';
  try {
    const j = JSON.parse(raw);
    out = (j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
  } catch (e) {
    out = raw;
  }
  out = String(out).trim();
  return out ? { text: out } : { error: 'empty' };
}

async function answer(question) {
  let out = await askModel(question);
  if (out.limit === 'short' || out.error) {
    await new Promise(function (r) { setTimeout(r, 2500); });
    out = await askModel(question);
  }
  if (out.text) return out.text;
  if (out.limit === 'day') return 'خلصت حصة الموديل المجانية للنهاردة (١٠٠ رد في اليوم)، وبترجع بعد ١٢ بالليل بتوقيت جرينتش. جرب تاني بكرة 🙏';
  if (out.limit === 'short') return 'استنى نص دقيقة كده وابعتلي تاني 🙏';
  return 'مش قادر أوصل للموديل دلوقتي. جرب تاني بعد شوية.';
}

module.exports = async function handler(req, res) {
  const token = process.env.TELEGRAM_TOKEN;
  if (!token) {
    res.status(500).json({ ok: false, error: 'TELEGRAM_TOKEN is not set' });
    return;
  }
  if (req.method !== 'POST') {
    res.status(200).json({ ok: true, bot: 'alive', model: MODEL, hint: 'POST the Telegram webhook here' });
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
