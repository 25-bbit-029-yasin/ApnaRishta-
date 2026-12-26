// Message delete rules. No UI code here.
// "Delete for me": hidden only for that member. "Delete for everyone": only the sender, text removed for both.
export const visibleTo = (list, userId) => list.filter((m) => !m.hiddenFor?.includes(userId));

export const deleteForMe = (list, messageId, userId) => list.map((m) =>
  (m.id === messageId && !m.hiddenFor?.includes(userId) ? { ...m, hiddenFor: [...(m.hiddenFor || []), userId] } : m));

// guardText is never shown: the chat filter still needs it to catch a number sent in pieces and then deleted
export const deleteForEveryone = (list, messageId, userId) => list.map((m) =>
  (m.id === messageId && m.senderId === userId && !m.deleted ? { ...m, deleted: true, text: '', guardText: m.guardText ?? m.text } : m));

// Admin changes. guardText keeps what the member really wrote, so the chat filter is not affected.
export const adminEdit = (list, messageId, text) => list.map((m) =>
  (m.id === messageId && !m.deleted ? { ...m, text, editedByAdmin: true, guardText: m.guardText ?? m.text } : m));

export const adminDelete = (list, messageId) => list.map((m) =>
  (m.id === messageId && !m.deleted ? { ...m, deleted: true, deletedByAdmin: true, text: '', guardText: m.guardText ?? m.text } : m));
