export const HALF_HOUR = 30 * 60 * 1000;
export const fold = value => String(value || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
export function turkeyDay(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const values = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
export function shiftDay(day, offset) {
  const date = new Date(`${day}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + offset); return date.toISOString().slice(0, 10);
}
export function isWeekend(day) {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay(); return weekday === 0 || weekday === 6;
}
export function mealDayLabel(day, today = turkeyDay()) {
  if (day === today) return 'Bugün ne yesek?';
  if (day === shiftDay(today, -1)) return 'Dün ne vardı?';
  if (day === shiftDay(today, 1)) return 'Yarın ne var?';
  return `${new Date(`${day}T12:00:00Z`).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day:'numeric', month:'long', year:'numeric' })} menüsü`;
}
export function category(item) {
  const text = fold(item.baslik);
  if (/sinav|vize|butunleme|mazeret/.test(text)) return 'sinav';
  if (/ders|program|odek|kayit/.test(text)) return 'ders';
  if (/etkinlik|konferans|seminer|kongre|soylesi/.test(text)) return 'etkinlik';
  return 'genel';
}
export function filterAnnouncements(items, sources, selection) {
  if (!selection?.kaynak) return [];
  const ids = new Set([selection.kaynak]);
  if (selection.bolum) ids.add(selection.bolum);
  else sources.filter(x => x.fakulte === selection.kaynak).forEach(x => ids.add(x.id));
  if (selection.genelDahil) { ids.add('genel'); ids.add('sks'); }
  const terms = fold(selection.ders).split(/\s+/).filter(Boolean);
  return items.filter(x => ids.has(x.kaynak) && terms.every(term => fold(`${x.baslik} ${x.ozet || ''} ${x.icerik?.replace(/<[^>]*>/g, ' ') || ''}`).includes(term)) && (!selection.konu || category(x) === selection.konu))
    .sort((a, b) => (b.tarih || '').localeCompare(a.tarih || ''));
}
export const routeKey = route => `${route.url || ''}|${route.ad}`;
export const campusScore = route => /universite|kampus/.test(fold(route.ad)) ? 2 : /universite|kampus|firat uni/.test(fold(`${route.gidis} ${route.donus}`)) ? 1 : 0;
export function sortRoutes(routes, { favorites = [], visits = {}, order = 'kullanim' } = {}) {
  return [...routes].sort((a, b) => {
    const fav = Number(favorites.includes(routeKey(b))) - Number(favorites.includes(routeKey(a)));
    if (fav) return fav;
    if (order === 'kullanim') { const diff = (visits[routeKey(b)] || 0) - (visits[routeKey(a)] || 0); if (diff) return diff; }
    if (order !== 'ad') { const diff = campusScore(b) - campusScore(a); if (diff) return diff; }
    return a.ad.localeCompare(b.ad, 'tr');
  });
}
export function safeExternalUrl(value) {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '#'; }
  catch { return '#'; }
}

// --- Otobüs geri sayımı: tarifeye göre sonraki seferler (Türkiye saati, UTC+3) ---
const dayType = day => { const w = new Date(`${day}T12:00:00Z`).getUTCDay(); return w === 0 ? '2' : w === 6 ? '1' : '0'; };
export function nextDepartures(route, now = new Date(), count = 2) {
  const day = turkeyDay(now), turkey = new Date(now.getTime() + 3 * 3600e3);
  const nowMin = turkey.getUTCHours() * 60 + turkey.getUTCMinutes();
  const minutes = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
  const times = (d, dir) => (route?.tarifeler?.[dayType(d)]?.[dir]?.saatler || []).map(t => ({ t, m: minutes(t) })).filter(x => Number.isFinite(x.m)).sort((a, b) => a.m - b.m);
  const out = {};
  for (const dir of ['gidis', 'donus']) {
    const durak = route?.tarifeler?.[dayType(day)]?.[dir]?.durak || route?.tarifeler?.[dayType(shiftDay(day, 1))]?.[dir]?.durak || '';
    let next = times(day, dir).filter(x => x.m >= nowMin).slice(0, count).map(x => ({ saat: x.t, dakika: x.m - nowMin, yarin: false, etiket: x.t }));
    if (!next.length) {
      const first = times(shiftDay(day, 1), dir)[0];
      if (first) next = [{ saat: first.t, dakika: first.m + 1440 - nowMin, yarin: true, etiket: `yarın ${first.t}` }];
    }
    out[dir] = { durak, seferler: next };
  }
  return out;
}
