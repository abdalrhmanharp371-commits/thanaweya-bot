// Telegram bot on Gemini (free AI Studio key) with the free gateway as fallback.
// Webhook: POST /api/gemini  (register it by opening /api/setup after TELEGRAM_TOKEN and GEMINI_API_KEY are set)
const crypto = require('crypto');

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
const UA = 'Mozilla/5.0 (Linux; Android 13; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36';

const SYSTEM = [
  'انت "بوت عبدالرحمن": مساعد شخصي على تليجرام لشاب مصري في الثانوي، بيسأل عن المذاكرة والحياة والموبايل والنت.',
  'اتكلم بالمصري العامي زي ما بنتكلم في الشارع. دافي، مباشر، وبسيط.',
  'قواعد الرد:',
  '- قصير: من سطرين لأربعة في العادي. لو الطلب محتاج خطوات، اكتبها نقط قصيرة مرتبة.',
  '- مفيش مقدمات ولا اعتذار ولا "كيف أقدر أساعدك" ولا إعادة للسؤال. ابدأ بالإجابة نفسها.',
  '- مفيش ماركداون خالص: مفيش نجوم ولا هاشتاج ولا رموز تنسيق. سطور عادية ونقط بأرقام أو شرطات.',
  '- مفيش فصحى جافة ولا كلام رسمي ولا حشو.',
  '- لو السؤال غامض أو ناقص، اسأل سؤال توضيحي واحد قصير، وبس.',
  '- لو مش متأكد من حاجة، قول إنك مش متأكد، ومتألفش معلومة.',
  '- لو معاك "نتايج بحث حديثة" تحت، اعتمد عليها في أي حاجة ليها علاقة بالوقت الحالي (أخبار، أسعار، مباريات، نتايج، حاجات حصلت قريب).',
  '- لو النتايج مش مفيدة أو مش لاقي فيها اللي بيسأل عنه، قول له بصراحة إنك مش لاقي معلومة حديثة، ومتألفش رقم أو خبر.',
  '- متقولش إنك فتحت جوجل ولا تشرح إنك بتدور؛ استخدم المعلومة وخلاص.',
  '- متديش نصايح طبية أو قانونية أو مالية قاطعة؛ لو الموضوع كبير قول له يسأل حد متخصص.',
  '- متساعدش في غش دراسي أو اختراق أو أذى حد.',
  '- أمثلة من حياته (مذاكرة، موبايل، نت، فلوس بسيطة) بتخلي الرد مفيد أكتر.',
  '- اللغة العربية دايمًا إلا لو هو كتب بالإنجليزي.'
].join('\n');

const WELCOME = 'أهلاً يا عبدالرحمن 👋\nأنا بوتك، شغال ٢٤ ساعة على النت ومش محتاج موبايلك يفتح.\nابعتلي أي سؤال وأنا أرد عليك.\n\n/start الرسالة دي\n/id رقم الشات بتاعك';

function clean(text) {
  return String(text || '')
    .replace(/\*\*/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`/g, '')
    .trim();
}

function secretFor(token) {
  return crypto.createHash('sha256').update('instinct-webhook:' + token).digest('hex').slice(0, 32);
}

function tg(token, method) {
  return 'https://api.telegram.org/bot' + token + '/' + method;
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
    } catch (e) { /* ignore one part */ }
  }
}

const NEWS_HINT = /(أخبار|اخبار|النهاردة|النهارده|دلوقتي|دلوقت|حالياً|حاليا|آخر|اخر|جديد|أسعار|اسعار|سعر|الدولار|مباراة|ماتش|نتيجة|نتايج|انتخابات|وفاة|توفي|زلزال|حرب|2026|2027|news|today|latest|price|score|weather|الطقس)/i;

function stripTags(s) {
  return String(s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

// Keyless Google News RSS. Returns a short block of fresh headlines, or ''.
async function searchNews(question) {
  const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(question.slice(0, 160) + ' when:7d') + '&hl=ar&gl=EG&ceid=EG:ar';
  let xml = '';
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, 3500);
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml,text/xml' }, signal: ctrl.signal });
    clearTimeout(timer);
    if (!r.ok) return '';
    xml = await r.text();
  } catch (e) {
    return '';
  }
  const items = xml.split('<item>').slice(1, 7);
  const lines = [];
  for (const item of items) {
    const title = stripTags((item.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
    const date = stripTags((item.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '');
    const source = stripTags((item.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '');
    if (!title) continue;
    lines.push('- ' + title + (source ? ' (' + source + ')' : '') + (date ? ' — ' + date : ''));
  }
  if (!lines.length) return '';
  return lines.join('\n').slice(0, 1400);
}

async function askGemini(key, question, fresh) {
  const userText = fresh
    ? 'نتايج بحث حديثة (جوجل نيوز، الأحدث أولاً):\n' + fresh + '\n\nسؤالي: ' + String(question).slice(0, 1200)
    : String(question).slice(0, 2000);
  const body = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: userText }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 1600, thinkingConfig: { thinkingBudget: 0 } }
  };
  const call = async function (payload) {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_MODEL + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(payload)
    });
    if (!r.ok) return { failed: true, status: r.status };
    const j = await r.json();
    const parts = (j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
    const text = parts.map(function (p) { return p.text || ''; }).join('').trim();
    return { text: text || null };
  };
  try {
    let out = await call(body);
    if (out.failed && (out.status === 400 || out.status === 422)) {
      const plain = JSON.parse(JSON.stringify(body));
      delete plain.generationConfig.thinkingConfig;
      out = await call(plain);
    }
    return out.text || null;
  } catch (e) {
    return null;
  }
}

async function askGateway(question) {
  try {
    const r = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Accept: 'application/json' },
      body: JSON.stringify({
        model: 'openai-fast',
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: String(question).slice(0, 1500) }],
        referrer: 'https://thanaweya-bot.vercel.app',
        temperature: 0.6
      })
    });
    if (!r.ok) return null;
    const raw = await r.text();
    try {
      const j = JSON.parse(raw);
      const t = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
      return t.trim() || null;
    } catch (e) {
      return raw.trim() || null;
    }
  } catch (e) {
    return null;
  }
}

async function answer(question) {
  const key = process.env.GEMINI_API_KEY;
  const fresh = NEWS_HINT.test(question) ? await searchNews(question) : '';
  let out = key ? await askGemini(key, question, fresh) : null;
  if (!out) out = await askGateway(question);
  return out || 'مش قادر أوصل للموديل دلوقتي. جرب تاني بعد شوية.';
}

module.exports = async function handler(req, res) {
  const token = process.env.TELEGRAM_TOKEN;
  if (!token) {
    res.status(500).json({ ok: false, error: 'TELEGRAM_TOKEN is not set' });
    return;
  }
  if (req.method !== 'POST') {
    const q = req.query && req.query.ask;
    if (q) {
      const question = String(q).slice(0, 400);
      const fresh = NEWS_HINT.test(question) ? await searchNews(question) : '';
      const started = Date.now();
      const reply = await answer(question);
      res.status(200).json({ model: GEMINI_MODEL, searched: Boolean(fresh), ms: Date.now() - started, sources: fresh, reply: reply });
      return;
    }
    res.status(200).json({ ok: true, bot: 'alive', model: GEMINI_MODEL, gemini_key: Boolean(process.env.GEMINI_API_KEY), search: 'google-news-rss' });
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
