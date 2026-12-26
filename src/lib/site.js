// Contact details & per-item visibility shown on the website. Shared by the browser and api/admin-profiles.js. No UI code.
export const SITE_DEFAULTS = {
  email: 'apnarishta.website@gmail.com',
  phone: '03446348430',
  whatsapp: '03446348430',
  instagram: 'https://www.instagram.com/apnarishta.website',
  showEmail: true,
  showPhone: true,
  showWhatsapp: true,
  showInstagram: true,
  dockEmail: true,
  dockPhone: true,
  dockWhatsapp: true,
  dockInstagram: true,
  extraLinks: [], // more dock icons added by the admin: { type, url }
  showStories: true,
  showMailForm: true,
  showWaForm: true,
  stories: {}, // { profileId: { page: true, home: false } }
};

export const EXTRA_TYPES = { facebook: 'Facebook', youtube: 'YouTube', tiktok: 'TikTok', telegram: 'Telegram', website: 'Website' };

// 0344..., +92 344... and 0092344... all become 92344...
export const phoneDigits = (value) => String(value || '').replace(/\D/g, '').replace(/^00/, '').replace(/^0/, '92');

// Split comma, semicolon, or newline separated contact numbers into a clean array
export const parsePhones = (value) =>
  String(value || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

// accepts a full Instagram link, "instagram.com/name", "@name" or "name"
const instagramUrl = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const name = raw
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(name) ? `https://www.instagram.com/${name}` : null;
};

// returns { site } when everything is valid, otherwise { error }
export function checkSite(input = {}) {
  const text = (key) => String(input[key] ?? '').trim();
  const bool = (key, fallback = true) => (input[key] === undefined ? fallback : Boolean(input[key]));

  const email = text('email');
  if (!/^[^\s@?&#/]+@[^\s@?&#/]+\.[^\s@?&#/]+$/.test(email)) return { error: 'Enter a valid email address.' };

  const phoneRaw = text('phone');
  const phoneList = parsePhones(phoneRaw);
  for (const num of phoneList) {
    const count = num.replace(/\D/g, '').length;
    if (!/^\+?[\d\s-]+$/.test(num) || count < 10 || count > 15) {
      return { error: `Enter valid contact number(s) separated by commas, e.g. 03446348430, 03001234567.` };
    }
  }

  const waRaw = text('whatsapp');
  if (waRaw) {
    const count = waRaw.replace(/\D/g, '').length;
    if (!/^\+?[\d\s-]+$/.test(waRaw) || count < 10 || count > 15) {
      return { error: 'Enter a valid WhatsApp number, or leave it empty.' };
    }
  }

  const instagram = instagramUrl(text('instagram'));
  if (instagram === null) return { error: 'Enter your Instagram link, for example https://www.instagram.com/yourname' };

  const extraLinks = [];
  for (const item of Array.isArray(input.extraLinks) ? input.extraLinks : []) {
    let url = String(item?.url ?? '').trim();
    if (!url) continue;
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    if (!EXTRA_TYPES[item.type] || !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url)) return { error: 'Enter a valid link for the added icon, for example https://facebook.com/yourpage' };
    extraLinks.push({ type: item.type, url });
  }
  if (extraLinks.length > 8) return { error: 'You can add at most 8 extra icons.' };

  const stories = {};
  for (const [id, v] of Object.entries(input.stories || {}).slice(0, 500)) {
    if (v?.page || v?.home) stories[id] = { page: Boolean(v.page), home: Boolean(v.home), doneAt: Number(v.doneAt) || 0 };
  }

  return {
    site: {
      extraLinks,
      stories,
      showStories: bool('showStories', true),
      showMailForm: bool('showMailForm', true),
      showWaForm: bool('showWaForm', true),
      email,
      phone: phoneList.join(', '),
      whatsapp: waRaw,
      instagram,
      showEmail: bool('showEmail', true),
      showPhone: bool('showPhone', true),
      showWhatsapp: bool('showWhatsapp', true),
      showInstagram: bool('showInstagram', true),
      dockEmail: bool('dockEmail', true),
      dockPhone: bool('dockPhone', true),
      dockWhatsapp: bool('dockWhatsapp', true),
      dockInstagram: bool('dockInstagram', true),
    },
  };
}

export function getVisibleSiteItems(site = {}) {
  const items = [];
  if (site.showEmail !== false && site.email) items.push('email');
  if (site.showPhone !== false && parsePhones(site.phone).length > 0) items.push('phone');
  if (site.showWhatsapp !== false && site.whatsapp) items.push('whatsapp');
  if (site.showInstagram !== false && site.instagram) items.push('instagram');
  return items;
}

export function getVisibleDockItems(site = {}) {
  const items = [];
  if (site.dockEmail !== false && site.email) items.push('email');
  if (site.dockPhone !== false && parsePhones(site.phone).length > 0) items.push('phone');
  if (site.dockInstagram !== false && site.instagram) items.push('instagram');
  if (site.dockWhatsapp !== false && site.whatsapp) items.push('whatsapp');
  return items;
}
