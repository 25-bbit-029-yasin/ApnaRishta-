// short texts for the return request and the marriage category
const W = {
  en: { category: 'Marriage category', first: 'First marriage (single)', secondWife: 'Second marriage, first wife is present', secondNoWife: 'Second marriage, no wife now', married: 'Married', ask: 'Request to make my profile public again', waiting: 'Request sent, waiting for admin', sent: 'Your request has been sent to the admin.', reason: 'Why do you want your profile to be public again?' },
  ur: { category: 'نکاح کی قسم', first: 'پہلی شادی (غیر شادی شدہ)', secondWife: 'دوسری شادی، پہلی بیوی موجود ہے', secondNoWife: 'دوسری شادی، اب بیوی نہیں', married: 'شادی شدہ', ask: 'پروفائل دوبارہ ظاہر کرنے کی درخواست', waiting: 'درخواست بھیج دی گئی، ایڈمن کا انتظار ہے', sent: 'آپ کی درخواست ایڈمن کو بھیج دی گئی ہے۔', reason: 'آپ اپنی پروفائل دوبارہ کیوں ظاہر کرنا چاہتے ہیں؟' },
  hi: { category: 'निकाह की श्रेणी', first: 'पहली शादी (अविवाहित)', secondWife: 'दूसरी शादी, पहली बीवी मौजूद है', secondNoWife: 'दूसरी शादी, अब बीवी नहीं', married: 'शादीशुदा', ask: 'प्रोफ़ाइल दोबारा दिखाने की दरख़्वास्त', waiting: 'दरख़्वास्त भेज दी गई, एडमिन का इंतज़ार है', sent: 'आपकी दरख़्वास्त एडमिन को भेज दी गई है।', reason: 'आप अपनी प्रोफ़ाइल दोबारा क्यों दिखाना चाहते हैं?' },
};
export const word = (lang, key) => (W[lang] || W.en)[key];
export const nikahLabel = word;
