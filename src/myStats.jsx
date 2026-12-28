// A member's own numbers on the dashboard. Only counts are shown, never who.
const TEXT = {
  en: ['My profile activity', 'Profile visitors', 'Total views', 'Interested in you', 'Added you to favourites'],
  ur: ['میری پروفائل کی سرگرمی', 'پروفائل دیکھنے والے', 'کل ویوز', 'آپ میں دلچسپی', 'آپ کو پسندیدہ بنایا'],
  hi: ['मेरी प्रोफ़ाइल की गतिविधि', 'प्रोफ़ाइल देखने वाले', 'कुल व्यूज़', 'आप में दिलचस्पी', 'आपको पसंदीदा बनाया'],
};

export function MyStats({ lang, stats }) {
  if (!stats || Array.isArray(stats)) return null;
  const [title, ...labels] = TEXT[lang] || TEXT.en;
  const values = [stats.visitors, stats.views, stats.interested, stats.favourites];
  return (
    <div data-my-stats className="glass-3d rounded-3xl p-5 space-y-3">
      <h2 className="font-bold text-sm text-[#493B42]">{title}</h2>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {labels.map((label, i) => (
          <div key={label} className="p-4 rounded-2xl bg-white/80 border border-white text-center">
            <p className="text-2xl font-bold text-[#493B42]">{values[i] ?? 0}</p>
            <p className="text-[11px] text-[#493B42]/70">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
