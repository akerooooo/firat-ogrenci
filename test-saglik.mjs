import assert from 'node:assert/strict';
import { checkHealth, hashOf, lastHash, govde } from './saglik.mjs';

const now = new Date('2026-12-02T09:00:00Z'); // Çarşamba, İstanbul 12:00
const ago = (h, t = now) => new Date(t.getTime() - h * 3600_000).toISOString();
const k = (h, durum = 'ok', t = now) => ({ durum, hata: null, sonBasari: ago(h, t), sonDeneme: ago(0, t) });
const taze = (t) => ({ kaynaklar: { okul: k(1, 'ok', t), kyk: k(1, 'ok', t), otobus: k(10, 'ok', t) } });
const kyk = { sehir: { gunler: { '2026-12-02': { kahvalti: [] } } } };
const okul = { gunler: { '2026-12-02': [{ ad: 'x' }] } };
const takvim = { etkinlikler: [{ ad: 'x', baslangic: '2027-09-01', bitis: '2027-10-03' }] };
const run = (o = {}) => checkHealth({ durum: taze(now), kyk, okul, takvim, now, ...o });

assert.deepEqual(run(), []);
// Eşikler
let d = taze(now); d.kaynaklar.kyk = k(7);
assert.equal(run({ durum: d }).length, 1);
d.kaynaklar.kyk = k(5.9); assert.deepEqual(run({ durum: d }), []);
d = taze(now); d.kaynaklar.okul = k(11); assert.deepEqual(run({ durum: d }), []);
d.kaynaklar.okul = k(13); assert.equal(run({ durum: d }).length, 1);
d = taze(now); d.kaynaklar.otobus = k(47); assert.deepEqual(run({ durum: d }), []);
d.kaynaklar.otobus = k(49); assert.equal(run({ durum: d }).length, 1);
// Hata durumu
d = taze(now); d.kaynaklar.okul = k(1, 'hata'); assert.equal(run({ durum: d }).length, 1);
d = taze(now); d.kaynaklar.kyk = k(1, 'hata'); assert.equal(run({ durum: d }).length, 1);
// Kayıt eksik / sonBasari yok
d = taze(now); delete d.kaynaklar.otobus; assert.equal(run({ durum: d }).length, 1);
d = taze(now); delete d.kaynaklar.kyk.sonBasari; assert.equal(run({ durum: d }).length, 1);
// KYK bugün menüsü: ayın 3'üne kadar tolerans
const n10 = new Date('2026-12-10T09:00:00Z');
assert.equal(checkHealth({ durum: taze(n10), kyk: { sehir: { gunler: {} } }, okul: { gunler: { '2026-12-10': [1] } }, takvim, now: n10 }).length, 1);
assert.equal(run({ kyk: { sehir: { gunler: {} } } }).length, 0); // ayın 2'si: tolerans
const n3 = new Date('2026-12-03T09:00:00Z');
assert.deepEqual(checkHealth({ durum: taze(n3), kyk: { sehir: { gunler: {} } }, okul: { gunler: { '2026-12-03': [1] } }, takvim, now: n3 }), []);
// Gece yarısından sonra İstanbul günü (21:30Z = ertesi gün 00:30)
const n4 = new Date('2026-12-09T21:30:00Z');
assert.equal(checkHealth({ durum: taze(n4), kyk, okul: { gunler: { '2026-12-10': [1] } }, takvim, now: n4 }).length, 1);
// Okul: bugün yok ama haftada (bu ay, bugüne kadar) başka gün var -> sorun yok; hiç yok -> sorun
const w = new Date('2026-12-09T09:00:00Z'); // Çarşamba, ayın 9'u
const rw = (okulV) => checkHealth({ durum: taze(w), kyk: { sehir: { gunler: { '2026-12-09': {} } } }, okul: { gunler: okulV }, takvim, now: w });
assert.deepEqual(rw({ '2026-12-07': [{ ad: 'x' }] }), []);
assert.deepEqual(rw({ '2026-12-09': [{ ad: 'x' }] }), []);
assert.equal(rw({ '2026-12-02': [{ ad: 'x' }] }).length, 1); // önceki hafta: bu hafta için veri yok
assert.equal(rw({}).length, 1);
assert.equal(rw({ '2026-12-09': [] }).length, 1);
// Ay başı, hafta ortası (1 Aralık Salı): tolerans
const m1 = new Date('2026-12-01T09:00:00Z');
assert.deepEqual(checkHealth({ durum: taze(m1), kyk: { sehir: { gunler: {} } }, okul: { gunler: {} }, takvim, now: m1 }), []);
// Ayın 4'ü Cuma ama hafta önceki aydan başlıyor (Pzt 2026-08-31 .. ay başı 09-01): 2026-09-04 Cuma, bu aydaki günler 1-4
const s4 = new Date('2026-09-04T09:00:00Z');
const rs = (g) => checkHealth({ durum: taze(s4), kyk: { sehir: { gunler: { '2026-09-04': {} } } }, okul: { gunler: g }, takvim, now: s4 });
assert.deepEqual(rs({ '2026-09-02': [1] }), []);
assert.equal(rs({ '2026-08-31': [1] }).length, 1); // geçen aydaki gün sayılmaz
// Resmî tatil 2027-01-01 (Cuma): sorun yok
const y = new Date('2027-01-01T09:00:00Z');
assert.deepEqual(checkHealth({ durum: taze(y), kyk: { sehir: { gunler: { '2027-01-01': {} } } }, okul: { gunler: {} }, takvim, now: y }), []);
// Bakım hatırlatmaları
assert.equal(run({ takvim: { etkinlikler: [{ ad: 'x', baslangic: '2026-12-20' }] } }).filter((x) => x.startsWith('Akademik takvim')).length, 1);
assert.equal(run({ takvim: { etkinlikler: [{ ad: 'x', baslangic: '2026-12-20', bitis: '2027-01-15' }] } }).length, 0);
assert.equal(run({ takvim: { etkinlikler: [{ ad: 'x', baslangic: '2027-01-01' }] } }).length, 0); // 30 gün sınırı (12-02 + 30 = 01-01)
assert.equal(run({ takvim: null }).length, 1);
const geç = new Date('2027-09-01T09:00:00Z'); // 60 gün sonrası = 2027-10-31 > son tatil 10-29
assert.ok(checkHealth({ durum: taze(geç), kyk: { sehir: { gunler: { '2027-09-01': {} } } }, okul: { gunler: { '2027-09-01': [1] } }, takvim, now: geç }).includes('Resmî tatil listesi güncellenmeli.'));
assert.ok(run().every((x) => !x.startsWith('Resmî tatil')));
// Hash ve işaret
assert.equal(hashOf(['a', 'b']), hashOf(['b', 'a']));
assert.notEqual(hashOf(['a']), hashOf(['a', 'b']));
const body = govde({ sorunlar: ['a'], durum: taze(now), runUrl: 'https://x/y' });
assert.equal(lastHash(['yok', body]), hashOf(['a']));
assert.ok(body.endsWith('---\n_Generated by [Claude Code](https://claude.ai/code)_'));
console.log('saglik testleri geçti');
