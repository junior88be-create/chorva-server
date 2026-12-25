// Bitta fermada bir nechta qurilma ishlaydi: telefondagi APK va xodimlarning Telegram'dagi ilovasi.
// Har bir qurilma o'z o'zgarishini oxirgi kelishilgan nusxaga (asos) solishtirib, faqat farqini yuboradi.
// Uydagi kompyuterdagi server farqlarni yozuv va maydon darajasida birlashtiradi: ikki kishi bitta molning
// har xil maydonini (masalan, biri izohini, biri holatini) o'zgartirsa, ikkalasi ham saqlanadi.
// Bu faylni ilova ham, server ham ishlatadi.

// homilalar 1.7 da qo'shilgan: eski bazada va eski qurilmada bu ro'yxat yo'q, shuning uchun hamma joyda "?? []".
export const ROYXATLAR = ['animals', 'plans', 'records', 'tallies', 'weighs', 'homilalar'];
// Ferma uchun umumiy sozlamalar. Qolganlari (ko'rilayotgan tur, xatlov usuli, bot kaliti, navbat) qurilmaning o'zida qoladi.
const SOZLAMA = ['digestHour', 'tallyEvery', 'tallyHour', 'vetName', 'vetPhone', 'script'];
const TG = ['chatId', 'chatTitle', 'eslatma'];

export const boshNusxa = () => ({ farm: '', onboarded: false, sozlama: {}, ...Object.fromEntries(ROYXATLAR.map((k) => [k, []])) });

// Holatdan umumiy qismi (nusxa: keyingi o'zgarishlar unga ta'sir qilmaydi).
export function umumiy(st) {
  const s = st.settings ?? {}, o = { farm: st.farm ?? '', onboarded: !!st.onboarded, sozlama: {} };
  for (const k of ROYXATLAR) o[k] = st[k] ?? [];
  for (const k of SOZLAMA) if (s[k] !== undefined) o.sozlama[k] = s[k];
  for (const k of TG) if (s.tg?.[k] !== undefined) o.sozlama['tg_' + k] = s.tg[k];
  return structuredClone(o);
}

// Serverdan kelgan umumiy nusxani holatga yozadi. Bor yozuvlar o'rnida yangilanadi: ekrandagi
// ochiq oyna ushlab turgan mol obyekti eskirib qolmaydi.
export function qoy(st, u) {
  st.farm = u.farm; st.onboarded = !!u.onboarded || !!st.onboarded;
  for (const k of ROYXATLAR) {
    const bor = new Map((st[k] ?? []).map((x) => [x.id, x]));
    st[k] = (u[k] ?? []).map((x) => {
      const o = bor.get(x.id); if (!o) return structuredClone(x);
      for (const m of Object.keys(o)) if (!(m in x)) delete o[m];
      return Object.assign(o, structuredClone(x));
    });
  }
  st.settings ??= {}; st.settings.tg ??= {};
  for (const [k, v] of Object.entries(u.sozlama ?? {})) if (k.startsWith('tg_')) st.settings.tg[k.slice(3)] = v; else st.settings[k] = v;
  return st;
}

// Umumiy nusxadan ilova holati (rahbar sahifasi va server eslatmalari uchun).
export function holatga(u) {
  const st = { v: 2, drafts: {}, settings: { tur: 'qoy', script: 'lotin', digestHour: 7, tallyEvery: 1, tallyHour: 18, tallyMode: 'belgi', tg: {} } }; return qoy(st, u);
}

const teng = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const kalitlar = (a, b) => new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);

// a dan b ga qanday o'zgarilgan: { farm, onboarded, sozlama: {k: v}, l: { animals: { yangi, ozg: [{id, f}], och } } }
export function farq(a, b) {
  const d = {};
  if (a.farm !== b.farm) d.farm = b.farm;
  if (!!a.onboarded !== !!b.onboarded) d.onboarded = !!b.onboarded;
  const s = {}; for (const k of kalitlar(a.sozlama, b.sozlama)) if (!teng(a.sozlama?.[k], b.sozlama?.[k])) s[k] = b.sozlama?.[k] ?? null;
  if (Object.keys(s).length) d.sozlama = s;
  for (const k of ROYXATLAR) {
    const eski = new Map((a[k] ?? []).map((x) => [x.id, x])), bor = new Set(), yangi = [], ozg = [];
    for (const x of b[k] ?? []) {
      bor.add(x.id); const o = eski.get(x.id);
      if (!o) yangi.push(x);
      else if (!teng(o, x)) { const f = {}; for (const m of kalitlar(o, x)) if (!teng(o[m], x[m])) f[m] = x[m] ?? null; ozg.push({ id: x.id, f }); }
    }
    const och = [...eski.keys()].filter((id) => !bor.has(id));
    if (yangi.length || ozg.length || och.length) (d.l ??= {})[k] = { ...(yangi.length && { yangi }), ...(ozg.length && { ozg }), ...(och.length && { och }) };
  }
  return d;
}
export const boshmi = (d) => !d || !Object.keys(d).length;

// Farqni nusxaga qo'llaydi (u o'zgarmaydi, yangi nusxa qaytadi).
// Boshqa qurilmada o'chirilgan yozuvning o'zgarishi e'tiborsiz qoladi: o'chirish ustun.
export function qol(u, d) {
  if (boshmi(d)) return u;
  const n = { ...u, sozlama: { ...u.sozlama, ...d.sozlama } };
  if ('farm' in d) n.farm = d.farm;
  if ('onboarded' in d) n.onboarded = !!u.onboarded || !!d.onboarded;
  for (const k of ROYXATLAR) {
    const x = d.l?.[k]; if (!x) continue;
    const och = new Set(x.och ?? []), ozg = new Map((x.ozg ?? []).map((o) => [o.id, o.f])), l = [], joy = new Map();
    for (const it of u[k] ?? []) { if (och.has(it.id)) continue; const f = ozg.get(it.id); joy.set(it.id, l.length); l.push(f ? { ...it, ...f } : it); }
    for (const it of x.yangi ?? []) { const i = joy.get(it.id); if (i === undefined) { joy.set(it.id, l.length); l.push(it); } else l[i] = { ...l[i], ...it }; }
    n[k] = l;
  }
  return n;
}

// Server qabul qilishdan oldin tekshiradi: buzilgan yoki juda katta farq bazani buzmasin.
const obyekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const idli = (x) => obyekt(x) && typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 64;
export function tekshir(d) {
  if (d == null) return;
  if (!obyekt(d)) throw new Error('farq');
  if ('farm' in d && (typeof d.farm !== 'string' || d.farm.length > 200)) throw new Error('farm');
  if ('sozlama' in d && (!obyekt(d.sozlama) || Object.keys(d.sozlama).some((k) => !SOZLAMA.includes(k) && !TG.map((t) => 'tg_' + t).includes(k)))) throw new Error('sozlama');
  if ('l' in d) {
    if (!obyekt(d.l)) throw new Error('l');
    for (const [k, x] of Object.entries(d.l)) {
      if (!ROYXATLAR.includes(k) || !obyekt(x)) throw new Error('royxat');
      if (x.yangi && (!Array.isArray(x.yangi) || !x.yangi.every(idli))) throw new Error('yangi');
      if (x.ozg && (!Array.isArray(x.ozg) || !x.ozg.every((o) => idli(o) && obyekt(o.f) && !('id' in o.f)))) throw new Error('ozg');
      if (x.och && (!Array.isArray(x.och) || !x.och.every((i) => typeof i === 'string'))) throw new Error('och');
    }
  }
}
