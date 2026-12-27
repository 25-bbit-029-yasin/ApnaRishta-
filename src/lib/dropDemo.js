// removes the old sample profiles (ids like ar-f-01) and their sample chats from this browser
const demo = /^(ar-[fm]-\d+|(int|msg|notif)-seed.*|msg-\d)$/;
try {
  for (const key of ['profiles_v2', 'interests_v1', 'chat_v1', 'notifications_v1'].map((k) => `apna_rishta_${k}`)) {
    const list = JSON.parse(localStorage.getItem(key));
    if (!Array.isArray(list)) continue;
    const kept = list.filter((x) => ![x.id, x.senderId, x.receiverId, x.userId].some((v) => demo.test(v || '')));
    if (kept.length !== list.length) localStorage.setItem(key, JSON.stringify(kept));
  }
} catch {}
