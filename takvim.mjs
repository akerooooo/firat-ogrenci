import { turkeyDay, safeExternalUrl } from './model.mjs';
const TURLER = new Set(['sinav', 'tatil', 'kayit', 'ders', 'diger']);
const TUR_AD = { sinav: 'Sınav', tatil: 'Tatil', kayit: 'Kayıt', ders: 'Ders', diger: 'Diğer' };
const validDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));
const dayDiff = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
const endOf = event => event.bitis && validDay(event.bitis) && event.bitis >= event.baslangic ? event.bitis : event.baslangic;
const gun = n => `${n} gün`;

// Bitişi bugünden önce olmayan, geçerli etkinlikler; başlangıca göre sıralı.
export function upcomingEvents(events, today = turkeyDay(), limit = Infinity) {
  return (Array.isArray(events) ? events : [])
    .filter(e => e && typeof e.ad === 'string' && validDay(e.baslangic) && endOf(e) >= today)
    .sort((a, b) => a.baslangic.localeCompare(b.baslangic) || endOf(a).localeCompare(endOf(b)))
    .slice(0, limit);
}
export function countdownText(event, today = turkeyDay()) {
  const start = dayDiff(today, event.baslangic), end = dayDiff(today, endOf(event));
  if (end < 0) return 'Sona erdi';
  if (start > 1) return `${gun(start)} kaldı`;
  if (start === 1) return 'Yarın başlıyor';
  if (start === 0) return end > 0 ? `Bugün başlıyor · ${gun(end)} sürecek` : 'Bugün başlıyor';
  return end === 0 ? 'Bugün son gün' : `Devam ediyor · ${gun(end)} kaldı`;
}
const fmt = day => new Date(`${day}T12:00:00+03:00`).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long' });
export const rangeText = event => endOf(event) === event.baslangic ? fmt(event.baslangic) : `${fmt(event.baslangic)} – ${fmt(endOf(event))}`;

const el = (tag, text, className) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (className) n.className = className; return n; };
export function renderTakvim(data, today = turkeyDay()) {
  const root = document.getElementById('takvimIcerik'); if (!root) return;
  const items = upcomingEvents(data?.etkinlikler, today);
  const children = [];
  if (!items.length) {
    children.push(el('p', data?.etkinlikler?.length ? 'Yaklaşan akademik takvim etkinliği kalmadı.' : 'Akademik takvim henüz eklenmedi', 'empty'));
  } else {
    const [next, ...rest] = items;
    const card = el('article', undefined, 'takvim-next');
    card.append(el('span', `Sıradaki · ${TUR_AD[TURLER.has(next.tur) ? next.tur : 'diger']}`, 'eyebrow'), el('h3', next.ad), el('strong', countdownText(next, today), 'takvim-count'), el('p', rangeText(next), 'muted'));
    children.push(card);
    if (rest.length) {
      const list = el('ul', undefined, 'takvim-list');
      for (const e of rest.slice(0, 6)) {
        const li = el('li'), info = el('div');
        info.append(el('strong', e.ad), el('span', rangeText(e), 'muted'));
        li.append(info, el('span', countdownText(e, today), 'tag'));
        list.append(li);
      }
      children.push(list);
    }
  }
  const url = safeExternalUrl(data?.kaynak);
  if (url && url !== '#') {
    const note = el('p', undefined, 'data-note'), a = el('a', 'Resmî takvim');
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    note.append(a, ` · ${data.kaynakAdi || 'Fırat Üniversitesi'}${validDay(data.kontrol) ? ` · Kontrol: ${fmt(data.kontrol)}` : ''}`);
    children.push(note);
  }
  root.replaceChildren(...children);
}
export async function initTakvim() {
  let data = null;
  try { const r = await fetch('data/takvim.json', { cache: 'no-cache', signal: AbortSignal.timeout(20000) }); if (r.ok) data = await r.json(); } catch { /* boş durum gösterilir */ }
  renderTakvim(data);
}
