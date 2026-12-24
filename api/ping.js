// Health check: proves the deployment runs, the token is visible, and the free model answers
// from this network with the bot's own system prompt. /api/ping?q=<question> tests a real question.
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

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const q = String((req.query && req.query.q) || 'قول جملة قصيرة بالعربي').slice(0, 300);
  const started = Date.now();
  try {
    const r = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA, Accept: 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: q }],
        referrer: REFERRER,
        temperature: 0.6
      })
    });
    const raw = await r.text();
    let reply = raw;
    try {
      const j = JSON.parse(raw);
      reply = (j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || raw;
      if (!j.choices && j.error) reply = JSON.stringify(j.error);
    } catch (e) { /* plain text */ }
    res.status(200).json({
      deployment: 'ok',
      model: MODEL,
      model_status: r.status,
      model_ok: r.ok,
      ms: Date.now() - started,
      reply: String(reply).slice(0, 1200),
      region: process.env.VERCEL_REGION || null,
      token_set: Boolean(process.env.TELEGRAM_TOKEN)
    });
  } catch (e) {
    res.status(500).json({ deployment: 'ok', model_error: String((e && e.message) || e) });
  }
};

module.exports.config = { maxDuration: 60 };
