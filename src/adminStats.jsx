// Admin dashboard: visitors and activity, and the featured profiles list.
const box = 'p-4 rounded-2xl bg-white border border-[#E8C9D5]';

export function AdminStats({ stats, local }) {
  // the test mode on one computer has no server, so it counts what is in this browser
  const s = stats === null
    ? { interests: local.interests.length, interestedMembers: new Set(local.interests.map((i) => i.senderId)).size, accepted: local.interests.filter((i) => i.status === 'accepted').length, messages: local.messages.length, favourites: local.favourites.length }
    : stats;
  if (Array.isArray(s)) return <p className="text-xs text-[#493B42]/65">Loading visitors and activity…</p>;
  const cards = [
    ['Total Visitors', s.visitors], ['Visitors Today', s.today], ['Total Visits', s.visits],
    ['Interested Members', s.interestedMembers], ['Interests Sent', s.interests], ['Interests Accepted', s.accepted],
    ['Messages Sent', s.messages], ['Favourites', s.favourites], ['Members with Favourites', s.favouriteMembers],
  ].filter(([, v]) => v !== undefined);
  return (
    <div data-stats className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {cards.map(([label, val]) => (
          <div key={label} className={box}>
            <p className="text-[11px] text-[#493B42]/65">{label}</p>
            <p className="text-xl font-bold text-[#493B42] mt-1">{val}</p>
          </div>
        ))}
      </div>
      {s.places && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className={box}>
            <h3 className="font-bold text-sm mb-2">Visitor locations</h3>
            {!s.places.length && <p className="text-[#493B42]/65">No visitors yet.</p>}
            {s.places.map(([name, n]) => <p key={name} className="flex justify-between gap-3 py-1 border-b border-[#F3E5EB]"><span>{name}</span><b>{n}</b></p>)}
          </div>
          <div className={box}>
            <h3 className="font-bold text-sm mb-2">Latest visitors</h3>
            {!s.recent.length && <p className="text-[#493B42]/65">No visitors yet.</p>}
            {s.recent.map((v, i) => <p key={i} className="flex justify-between gap-3 py-1 border-b border-[#F3E5EB]"><span>{[v.city, v.country].filter(Boolean).join(', ') || 'Unknown'}</span><span className="text-[#493B42]/65">{new Date(v.at).toLocaleString()}</span></p>)}
          </div>
        </div>
      )}
    </div>
  );
}

export function FeaturedPanel({ profiles, onToggle }) {
  const featured = profiles.filter((p) => p.isFeatured && p.status === 'approved');
  return (
    <div data-featured className="p-6 rounded-3xl bg-white border border-[#E8C9D5] space-y-3 text-xs">
      <h3 className="font-bold text-sm">★ Featured profiles ({featured.length})</h3>
      <p className="text-[#493B42]/65">These show in "Featured Profiles" on the home page. Press "☆ Feature" next to a member below. A visitor sees up to 4; a logged-in member sees only the opposite gender.</p>
      <div className="flex flex-wrap gap-2">
        {featured.map((p) => (
          <span key={p.id} className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FFF1F5] border border-[#E8C9D5]">
            {p.firstName} {p.lastName} • {p.gender}
            <button onClick={() => onToggle(p)} aria-label={`Remove ${p.firstName} from featured`} className="font-bold text-rose-700">✕</button>
          </span>
        ))}
      </div>
    </div>
  );
}
