// Chat rule: no phone numbers, links, e-mails or social IDs.
// Ages, heights and dates stay allowed. No UI code here, so a server function can reuse it.
const WORDS = {
  0: 'zero sifar siffar صفر शून्य', 1: 'one aik ek ایک एक', 2: 'two do دو दो', 3: 'three teen تین तीन',
  4: 'four char chaar چار चार', 5: 'five panch paanch پانچ पांच पाँच', 6: 'six chay chhe che چھ छह',
  7: 'seven saat sat سات सात', 8: 'eight aath ath آٹھ आठ', 9: 'nine nau نو नौ',
};
const DIGIT = new Map(Object.entries(WORDS).flatMap(([d, list]) => list.split(' ').map((w) => [w, d])));
// more languages and bigger numbers
const MORE = 'ten eleven twelve twenty thirty forty fifty sixty seventy eighty ninety hundred thousand das gyarah barah bees tees chalees pachas sau hazar دس بیس تیس سو ہزار दस बीस सौ یو دوه درې څلور پنځه شپږ اووه اته نهه يک یک سه چهار پنج شش هفت هشت واحد اثنين ثلاثة أربعة خمسة ستة سبعة ثمانية تسعة ਇੱਕ ਦੋ ਤਿੰਨ ਚਾਰ ਪੰਜ ਛੇ ਸੱਤ ਅੱਠ ਨੌਂ এক দুই তিন চার পাঁচ ছয় সাত আট নয় uno dos tres cuatro cinco seis siete ocho nueve deux trois quatre cinq sept huit neuf eins zwei drei vier fünf sechs sieben acht neun bir iki üç dört beş altı yedi sekiz dokuz'.split(' ');
const NUMBER_WORDS = new Set([...DIGIT.keys(), ...MORE]);
const tokens = (text) => plain(text).match(/[\p{L}\p{M}]+/gu) || [];
// strict rule: no digit at all, no "zero", no message made of number words, no two number words together
function hasNumber(text) {
  if (/\p{N}/u.test(String(text).normalize('NFKC'))) return true;
  const list = tokens(text);
  if (!list.length) return false;
  if (list.some((w) => ['zero', 'sifar', 'siffar', 'صفر', 'शून्य'].includes(w))) return true;
  const is = list.map((w) => NUMBER_WORDS.has(w) || w in REPEAT_WORDS);
  return is.every(Boolean) || is.some((v, i) => v && is[i + 1]);
}
const REPEAT_WORDS = { double: 2, dabal: 2, triple: 3 };

const REPEAT = { double: 2, dabal: 2, triple: 3 };

const plain = (v) => String(v || '').normalize('NFKC').toLowerCase()
  .replace(/[\u200B-\u200F\u2060\uFEFF]/g, '')
  .replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F]/g, (d) => d.charCodeAt(0) - (d < '\u06F0' ? 0x660 : d < '\u0900' ? 0x6F0 : 0x966));

// number runs in one message: digits and number words with only spaces or symbols between them
function runs(text) {
  const clean = plain(text).replace(/\b(\d{1,2}[\/.-]\d{1,2}[\/.-](19|20)\d\d|(19|20)\d\d[\/.-]\d{1,2}[\/.-]\d{1,2}|(19|20)\d\d\s*(-|to|se)\s*(19|20)\d\d)\b/g, ' date ');
  const out = [];
  let run = '';
  let times = 1;
  let letters = 0;
  const end = () => { if (run) out.push(run); run = ''; };
  for (const token of clean.match(/\d+|[\p{L}\p{M}]+/gu) || []) {
    const digit = /^\d+$/.test(token) ? token : DIGIT.get(token);
    if (REPEAT[token]) times = REPEAT[token];
    else if (digit !== undefined) { run += digit.repeat(times); times = 1; }
    else if (run && (token === 'o' || token === 'oh')) run += '0';
    else { end(); times = 1; letters += token.length; }
  }
  end();
  return { list: out, letters };
}

const isMoney = (text, digits) => digits.length <= 8 && !/^(0|92)/.test(digits) && /\b(rs|pkr|rupees?|rupay|salary|income|tankhwah)\b/.test(plain(text));
const startsLikePhone = (d) => /^(0\d{2,}|92\d*|0092)/.test(d);

function hasPhone(text, recent) {
  const now = runs(text);
  if (now.list.some((d) => d.length >= 7 && !isMoney(text, d))) return true;
  const all = now.list.join('');
  if (all.length >= 10 && now.list.some(startsLikePhone)) return true;
  // a number sent in pieces over several messages
  const piece = (message) => {
    const r = runs(message);
    return r.list.length && (r.letters <= 8 || r.list.some(startsLikePhone)) ? r.list.join('') : '';
  };
  const current = piece(text);
  if (!current) return false;
  const earlier = recent.map(piece).join('');
  return Boolean(earlier) && earlier.length + current.length >= 7;
}

function hasLinkOrId(text) {
  const t = plain(text)
    .replace(/\s*[\[(]?\s*\b(dot|ڈاٹ)\b\s*[\])]?\s*(?=(com|net|org|pk)\b)/g, '.')
    .replace(/\bat the rate( of)?\b/g, '@')
    .replace(/\b(?:[a-z][ .\-_*]){3,}[a-z]\b/g, (m) => m.replace(/[^a-z]/g, '')); // w h a t s a p p
  return /[a-z0-9._%+-]+\s*@\s*[a-z0-9.-]+\.[a-z]{2,}/.test(t)
    || /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|pk|me|io|co|info)\b)/.test(t)
    || /\b(whats ?app|watsapp|wa\.me|insta|instagram|face ?book|fb|snap ?chat|tik ?tok|telegram|linked ?in|twitter|gmail|yahoo|hotmail|outlook|imo)\b/.test(t)
    || /(واٹس ?ایپ|انسٹا|فیس ?بک|جی ?میل)/.test(t)
    || /@[a-z0-9_.]{3,}/.test(t)
    || /\b(id|username|user name)\s*(hai|is|:|=)\s*[a-z]+[._\d][a-z0-9._]*/.test(t);
}

export const blockedInChat = (text, recent = []) => hasNumber(text) || hasLinkOrId(text) || hasPhone(text, recent);

// passes the rules but looks doubtful: only these messages go to the AI
const HINT = /\b(number|nmbr|num|call|contact|rabta|raabta|phone|fone|mobile|whats|watsap|id|account|app|add kar\w*|search kar\w*|text me|msg me|dm|inbox|e?mail|address)\b|نمبر|رابطہ|فون|کال|آئی ڈی|@/;
export const suspicious = (text) => HINT.test(plain(text)) || runs(text).list.join('').length >= 2;
