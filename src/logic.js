// Ilovaning hisob-kitobi. Bu yerda ekran ham, telefon ham yo'q: hammasi test qilinadi.
import { addDays, addMonths, ageMonths, atTime, diffDays, fmtDay, localDay, maxDay } from './dates.js';
import { T, TURLAR } from './turlar.js';

export const GROUPS = { ...T.qoy.guruh, ...T.mol.guruh };
export const OUT = { sotildi: 'Sotildi', soyildi: "So'yildi", oldi: "O'ldi", yoqoldi: "Yo'qoldi" };

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const tagSort = (a, b) => String(a.tag).localeCompare(String(b.tag), 'en', { numeric: true });
export const active = (st, tur) => st.animals.filter((a) => a.status === 'bor' && (!tur || a.tur === tur)).sort(tagSort);
export const sanoq = (st) => TURLAR.map((t) => [active(st, t).length, T[t].nom.toLowerCase()]).filter(([n]) => n).map(([n, nom]) => `${n} bosh ${nom}`).join(', ');

// Guruh yoshdan o'zi chiqadi: qo'zi 6 oyda to'qliga, 18 oyda sovliq yoki qo'chqorga o'tadi.
// Buzoq 6 oyda tana yoki buqachaga, keyin 24 oyda sigirga, 18 oyda buqaga. Yoshi noma'lumi katta hisoblanadi.
export function groupOf(a, today) {
  if (a.tur === 'mol') {
    const m = a.birth ? ageMonths(a.birth, today) : 999;
    return m < 6 ? 'buzoq' : a.sex === 'e' ? (m < 18 ? 'buqacha' : 'buqa') : m < 24 ? 'tana' : 'sigir';
  }
  if (a.birth) {
    const m = ageMonths(a.birth, today);
    if (m < 6) return 'qozi';
    if (m < 18) return 'toqli';
  }
  return a.sex === 'e' ? 'qochqor' : 'sovliq';
}

export function lastRecords(records) { // planId|animalId -> oxirgi yozuv
  const map = new Map();
  for (const r of records) for (const id of r.animalIds) {
    const k = r.planId + '|' + id, old = map.get(k);
    if (!old || r.date > old.date || (r.date === old.date && r.doseNo >= old.doseNo)) map.set(k, r);
  }
  return map;
}

export function dueFor(a, plan, last, today) {
  if (!plan.active || !plan.groups.includes(groupOf(a, today))) return null;
  const r = last.get(plan.id + '|' + a.id);
  if (r) {
    if (plan.boosterDays && r.doseNo === 1) return { date: addDays(r.date, plan.boosterDays), dose: 2 };
    return plan.everyMonths ? { date: addMonths(r.date, plan.everyMonths), dose: 3 } : null; // 3 = takroriy
  }
  if (!plan.start) return null;
  const old = a.birth && plan.minAgeMonths ? addMonths(a.birth, plan.minAgeMonths) : null;
  return { date: maxDay(plan.start, old, a.added), dose: 1 };
}

// Muddati yaqin (7 kun ichidagi) qo'ylar bitta ishga yig'iladi, kechikkanlar ham bittada.
export function ukolTasks(st, today) {
  const last = lastRecords(st.records), herd = active(st), out = [];
  for (const plan of st.plans) {
    const byDose = {};
    for (const a of herd) { const d = dueFor(a, plan, last, today); if (d) (byDose[d.dose] ??= []).push({ a, date: d.date }); }
    for (const [dose, items] of Object.entries(byDose)) {
      items.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : tagSort(x.a, y.a)));
      let cur = null;
      for (const it of items) {
        if (!cur || it.date > cur.limit) {
          cur = { type: 'ukol', plan, dose: +dose, first: it.date, ids: [], limit: maxDay(addDays(it.date, 6), it.date <= today ? today : null) };
          out.push(cur);
        }
        cur.ids.push(it.a.id); cur.end = it.date;
      }
    }
  }
  for (const t of out) t.left = diffDays(t.first, today);
  return out.sort((x, y) => x.left - y.left);
}

// ЎРҚ-1079: tug'ilgandan 14 kun o'tgach, undan keyin 1 oydan kechiktirmay birkalash.
export const tagWindow = (birth) => ({ from: addDays(birth, 14), to: addMonths(addDays(birth, 14), 1) });

export function lawTasks(st, today) {
  const out = [];
  for (const tur of TURLAR) {
    const yosh = active(st, tur).filter((a) => !a.tagged).map((a) => ({ a, w: a.birth ? tagWindow(a.birth) : { from: a.added, to: addMonths(a.added, 1) } }))
      .filter((x) => x.w.from <= today).sort((x, y) => (x.w.to < y.w.to ? -1 : 1));
    if (yosh.length) out.push({ type: 'birka', ids: yosh.map((x) => x.a.id), to: yosh[0].w.to, left: diffDays(yosh[0].w.to, today) });
  }
  for (const a of st.animals) {
    if (!a.tagged || a.deregDone) continue;
    if (a.status === 'soyildi' || a.status === 'oldi') { const to = addDays(a.outDate, 7); out.push({ type: 'chiqarish', ids: [a.id], to, left: diffDays(to, today) }); }
    if (a.status === 'sotildi') out.push({ type: 'egasi', ids: [a.id], to: null, left: 7 });
  }
  return out;
}

export function tallyDue(st, today, tur) {
  const every = st.settings.tallyEvery;
  if (!every) return null;
  const last = lastTally(st, tur);
  return last ? addDays(localDay(new Date(last.at)), every) : today;
}
export const lastTally = (st, tur) => st.tallies.reduce((m, t) => (t.tur === tur && (!m || t.at > m.at) ? t : m), null);

export function todayTasks(st, today) {
  const u = ukolTasks(st, today).filter((t) => t.left <= t.plan.leadDays);
  return [...u, ...lawTasks(st, today), ...tugishTasks(st, today)].sort((a, b) => a.left - b.left);
}

// ---------- Homiladorlik ----------
// Har bir homiladorlik alohida yozuv: { id, animalId, sana (aniqlangan), usul, qochSana, kutilgan, soni, otaId, izoh,
// holat: bor | tugdi | tushdi | yoq, yopildi, bolalar }. Oldingilari tarix bo'lib qoladi.
export const HOMILA_USUL = { uzi: 'UZI (ultratovush)', vet: "Veterinar ko'rigi", belgi: 'Tashqi belgilari' };
export const HOMILA_YOPIQ = { tugdi: "Tug'di", tushdi: 'Homila tushdi', yoq: 'Homilador emas ekan' };
export const homilaOf = (st, id) => (st.homilalar ?? []).find((h) => h.animalId === id && h.holat === 'bor') ?? null;
export const homilaTarix = (st, id) => (st.homilalar ?? []).filter((h) => h.animalId === id && h.holat !== 'bor').sort((a, b) => ((a.yopildi ?? a.sana) < (b.yopildi ?? b.sana) ? 1 : -1));
// Homilador bo'la oladigan: podadagi urg'ochi, qo'zi yoki buzoq emas.
export const homilaMumkin = (a, today) => a.status === 'bor' && a.sex === 'u' && groupOf(a, today) !== T[a.tur].yosh;
export const kutilganSana = (tur, qochSana) => (qochSana ? addDays(qochSana, T[tur].homilaKun) : null);
export const homiladorlar = (st, tur) => active(st, tur).map((a) => ({ a, h: homilaOf(st, a.id) })).filter((x) => x.h)
  .sort((x, y) => (x.h.kutilgan ?? '9') < (y.h.kutilgan ?? '9') ? -1 : (x.h.kutilgan ?? '9') > (y.h.kutilgan ?? '9') ? 1 : tagSort(x.a, y.a));
// Bola tug'ildi deb yozilganda onaning homiladorligi yopiladi. Egizaklar alohida yozilsa (jinsi har xil), bolalar soni qo'shiladi.
export function tugdi(st, damId, date, n) {
  const l = (st.homilalar ??= []), h = l.find((x) => x.animalId === damId && x.holat === 'bor');
  if (h) return Object.assign(h, { holat: 'tugdi', yopildi: date, bolalar: n });
  const t = l.filter((x) => x.animalId === damId && x.holat === 'tugdi' && x.yopildi === date).pop();
  if (t) t.bolalar = (t.bolalar ?? 0) + n;
  return t ?? null;
}
// Tug'ishiga 14 kun qolganlar bitta ishga yig'iladi. Kutilgan kun o'tib ketsa ham ishda turadi: kimdir yopguncha.
export const TUGISH_OLDIN = 14;
export function tugishTasks(st, today) {
  const out = [];
  for (const tur of TURLAR) {
    const l = homiladorlar(st, tur).filter((x) => x.h.kutilgan && diffDays(x.h.kutilgan, today) <= TUGISH_OLDIN);
    if (l.length) out.push({ type: 'tugish', tur, ids: l.map((x) => x.a.id), to: l[0].h.kutilgan, left: diffDays(l[0].h.kutilgan, today) });
  }
  return out;
}

// Xatlovni yakunlash: ko'rilganlar topildi, qolganlari "topilmadi" deb belgilanadi.
export function finishTally(st, draft, now = new Date()) {
  const day = localDay(now), { tur } = draft; st.drafts[tur] = null;
  if (draft.mode === 'bosh') {
    const t = { id: uid(), at: now.toISOString(), tur, mode: 'bosh', expected: active(st, tur).length, counted: draft.count, missing: [] };
    st.tallies.push(t); return t;
  }
  const seen = new Set(draft.seen), scope = active(st, tur), missing = [], found = [];
  for (const a of scope) {
    if (seen.has(a.id)) { if (a.missingSince) found.push(a.id); a.missingSince = null; a.lastSeen = day; }
    else { a.missingSince ??= day; missing.push(a.id); }
  }
  const t = { id: uid(), at: now.toISOString(), tur, mode: 'birka', expected: scope.length, counted: scope.length - missing.length, missing, found };
  st.tallies.push(t); return t;
}

export function addRecord(st, { plan, date, dose, ids, series = '', vet = '', note = '' }) {
  const r = { id: uid(), planId: plan.id, planName: plan.name, date, doseNo: dose, animalIds: ids, series, vet, note,
    holdUntil: plan.holdDays ? addDays(date, plan.holdDays) : null };
  st.records.push(r); return r;
}
export const holdOf = (st, id, today) => st.records.filter((r) => r.holdUntil && r.holdUntil >= today && r.animalIds.includes(id)).sort((a, b) => (a.holdUntil < b.holdUntil ? 1 : -1))[0] ?? null;

// "1-110, 115, A7" -> birkalar ro'yxati
export function parseTags(text) {
  const out = [];
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\D*)(\d+)[-–](?:\1)?(\d+)$/);
    if (m && +m[3] >= +m[2] && +m[3] - +m[2] < 2000) {
      const w = m[2].startsWith('0') ? m[2].length : 0;
      for (let i = +m[2]; i <= +m[3]; i++) out.push(m[1] + String(i).padStart(w, '0'));
    } else out.push(part);
  }
  return [...new Set(out)];
}
// Birkalarni bittalab yig'ish: yozilgan raqam (yoki ro'yxat, 1-110 oraliq) ro'yxatga qo'shiladi, oldin yozilgani qo'shilmaydi.
export function addTags(list, text, band = []) {
  const bor = new Set([...list, ...band].map((t) => t.toLowerCase())), added = [], dup = [];
  for (const t of parseTags(text)) { const k = t.toLowerCase(); if (bor.has(k)) dup.push(t); else { bor.add(k); added.push(t); } }
  return { list: [...list, ...added], added, dup };
}
export const takenTags = (st, tags, tur, exceptId) => { const used = new Set(active(st, tur).filter((a) => a.id !== exceptId).map((a) => a.tag.toLowerCase())); return tags.filter((t) => used.has(t.toLowerCase())); };
export const newAnimal = (o, today) => ({ id: uid(), tur: 'qoy', tag: '', sex: 'u', birth: null, breed: '', damId: null, tagged: true, gosId: '', note: '', status: 'bor', outDate: null, deregDone: false, missingSince: null, lastSeen: null, added: today, ...o });
export function findTag(st, q, tur) { // uzun davlat birkasining oxirgi 3 va undan ko'p raqami ham yetadi
  q = q.trim().toLowerCase(); const l = active(st, tur), a = l.find((x) => x.tag.toLowerCase() === q); if (a) return [a];
  return q.length > 2 ? l.filter((x) => x.tag.length > 5 && x.tag.toLowerCase().endsWith(q)) : [];
}
export function lambTag(st, dam, tur) { // birka qo'yilguncha vaqtinchalik nom: "12/1"
  const base = dam ? dam.tag : T[tur].harf; let i = 1; while (takenTags(st, [`${base}/${i}`], tur).length) i++; return `${base}/${i}`;
}

// ---------- Tirik vazn ----------
export const LOSS = 0.05; // oldingi vaznidan 5 foiz kamaysa, alohida ko'rsatiladi
export function parseKg(s, max = T.qoy.maxKg) { const t = String(s).replace(/\s/g, '').replace(',', '.'), n = /^\d+(\.\d*)?$/.test(t) ? +t : 0; return n > 0 && n <= max ? Math.round(n * 10) / 10 : null; }
export function fmtKg(n) { const [a, b] = Math.abs(n).toFixed(1).split('.'); return (n < 0 ? '−' : '') + a.replace(/\B(?=(\d{3})+$)/g, ' ') + (b === '0' ? '' : ',' + b); }
export const fmtDiff = (n) => (n > 0 ? '+' : '') + fmtKg(n);
export const weighsOf = (st, id) => st.weighs.filter((w) => w.animalId === id).sort((a, b) => (a.date < b.date ? 1 : -1)); // yangisi birinchi
export const prevWeigh = (st, id, date) => weighsOf(st, id).find((w) => w.date < date) ?? null;
export function addWeigh(st, { id, date, kg, photo = null, size = 0 }) { // kuniga bitta yozuv: qayta tortilsa, o'rniga yoziladi
  const old = st.weighs.find((w) => w.animalId === id && w.date === date);
  if (old) { old.kg = kg; if (photo) Object.assign(old, { photo, size }); return old; }
  const w = { id: uid(), animalId: id, date, kg, photo, size }; st.weighs.push(w); return w;
}
export function weighDay(st, day, tur) { // bir kunlik tortish yakuni
  const shu = new Set(st.animals.filter((a) => a.tur === tur).map((a) => a.id)), l = st.weighs.filter((w) => w.date === day && shu.has(w.animalId)), done = new Set(l.map((w) => w.animalId)), total = l.reduce((s, w) => s + w.kg, 0), lost = [];
  let diff = 0, days = 0;
  for (const w of l) { const p = prevWeigh(st, w.animalId, day); if (p) { diff += w.kg - p.kg; days += diffDays(day, p.date); } if (p && p.kg - w.kg >= p.kg * LOSS) lost.push({ id: w.animalId, diff: w.kg - p.kg }); }
  return { n: l.length, total, avg: l.length ? total / l.length : 0, perDay: days ? Math.round((diff * 1000) / days) : null, lost, rest: active(st, tur).filter((a) => !done.has(a.id) && !a.missingSince).map((a) => a.id) };
}
export function gain(w, prev) { const days = prev ? diffDays(w.date, prev.date) : 0; return days ? { diff: w.kg - prev.kg, days, perDay: Math.round(((w.kg - prev.kg) * 1000) / days) } : null; }

// Topilmagan qo'yga ukol "qilindi" deb oldindan belgilanmaydi.
export const present = (st, ids) => ids.filter((id) => !st.animals.find((a) => a.id === id)?.missingSince);

export const doseName = (t) => (t.plan.boosterDays ? { 1: '1-doza', 2: '2-doza', 3: 'qayta emlash' }[t.dose] : '');
export const leftText = (n) => (n < 0 ? `${-n} kun kechikdi` : n === 0 ? 'Bugun' : n === 1 ? 'Ertaga' : `${n} kun qoldi`);

const kunlar = (today, horizon, lines) => (day, text) => { const n = diffDays(day, today); if (n >= 0 && n <= horizon) lines.set(day, [...(lines.get(day) ?? []), text]); };
function ukolLines(st, today, put) {
  for (const t of ukolTasks(st, today)) {
    const head = `${t.plan.name}: ${t.ids.length} bosh ${T[t.plan.tur].nom.toLowerCase()}`;
    for (const n of new Set([t.plan.leadDays, 7, 3, 1])) if (n > 0 && n <= t.plan.leadDays) put(addDays(t.first, -n), `${head}, ${n === 1 ? 'ertaga' : n + ' kun qoldi'}`);
    put(t.first, `${head}, bugun`);
    for (let i = 1; i <= 60; i += i < 14 ? 1 : 7) put(addDays(t.first, i), `${head}, ${i} kun kechikdi`);
  }
}

// Telegram guruhiga ukol eslatmasi: telefondagi eslatma kunlari, kuniga bitta xabar.
// Vaqt millisekundda beriladi: fondagi kod soat mintaqasini bilmasa ham to'g'ri ishlaydi.
export function tgReminders(st, now = new Date(), horizon = 120) {
  const today = localDay(now), lines = new Map();
  ukolLines(st, today, kunlar(today, horizon, lines));
  return [...lines].sort().map(([day, l]) => ({ day, at: +atTime(day, st.settings.digestHour), until: +atTime(addDays(day, 1), 0), text: `💉 Ukol eslatmasi, ${fmtDay(day)}\n${l.join('\n')}` }));
}

// Telefon eslatmalari: hech narsa qilinmasa qaysi kuni nima chiqishini oldindan hisoblaydi.
export function buildNotifications(st, now = new Date(), horizon = 120) {
  const today = localDay(now), { digestHour, tallyHour } = st.settings, out = [], lines = new Map();
  const put = kunlar(today, horizon, lines);
  ukolLines(st, today, put);
  for (const a of active(st).filter((x) => !x.tagged && x.birth)) {
    const w = tagWindow(a.birth);
    for (const d of new Set([w.from, addDays(w.from, 14), addDays(w.to, -3), w.to])) put(d, `${T[a.tur].Bola} ${a.tag}: birkalash muddati ${fmtDay(w.to, today)}gacha`);
  }
  for (const { a, h } of TURLAR.flatMap((t) => homiladorlar(st, t))) if (h.kutilgan) {
    for (const n of [7, 1, 0]) put(addDays(h.kutilgan, -n), `${T[a.tur].nom} №${a.tag}: ${n === 0 ? "bugun tug'ishi kutilmoqda" : n === 1 ? "ertaga tug'ishi kutilmoqda" : `tug'ishiga ${n} kun qoldi`}`);
  }
  for (const t of lawTasks(st, today)) if (t.type === 'chiqarish') {
    const a = st.animals.find((x) => x.id === t.ids[0]);
    for (const n of [5, 3, 1, 0]) put(addDays(t.to, -n), `${T[a.tur].nom} №${a.tag}: ${fmtDay(t.to, today)}gacha hisobdan chiqaring`);
  }
  let id = 1000;
  for (const [day, l] of [...lines].sort()) {
    const at = atTime(day, digestHour); if (at <= now) continue;
    out.push({ id: id++, at, title: l.length === 1 ? 'Bugungi ish' : `Bugungi ishlar: ${l.length} ta`, body: l.slice(0, 5).join('\n') + (l.length > 5 ? `\nYana ${l.length - 5} ta` : '') });
  }
  id = 5000;
  const xatlov = TURLAR.map((t) => ({ n: active(st, t).length, due: tallyDue(st, today, t), nom: T[t].nom.toLowerCase() })).filter((x) => x.n && x.due);
  for (let i = 0; i < 60; i++) {
    const day = addDays(today, i), at = atTime(day, tallyHour), l = xatlov.filter((x) => x.due <= day); if (at <= now || !l.length) continue;
    out.push({ id: id++, at, title: 'Xatlov vaqti', body: `${l.map((x) => `${x.n} bosh ${x.nom}`).join(', ')} bo'lishi kerak. Sanab chiqing.` });
  }
  return out;
}

export function toCsv(st, kind, today) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
  const num = (n) => (n === undefined ? '' : String(n).replace('.', ','));
  const tagOf = (id) => st.animals.find((a) => a.id === id)?.tag ?? '?', turi = (a) => (a ? T[a.tur].nom : '');
  const rows = kind === 'vazn'
    ? [['Sana', 'Turi', 'Birka', 'Guruh', 'Tirik vazni, kg', 'Oldingi vazni, kg', 'Foto'],
      ...[...st.weighs].sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1)).map((w) => { const a = st.animals.find((x) => x.id === w.animalId); return [w.date, turi(a), a?.tag ?? '?', a ? GROUPS[groupOf(a, w.date)] : '', num(w.kg), num(prevWeigh(st, w.animalId, w.date)?.kg), w.photo ? 'bor' : '']; })]
    : kind === 'ukol'
    ? [['Sana', 'Turi', 'Ukol yoki ishlov', 'Doza', 'Bosh soni', 'Birkalar', 'Seriya', 'Veterinar', 'Izoh'],
      ...[...st.records].sort((a, b) => (a.date < b.date ? -1 : 1)).map((r) => [r.date, turi(st.animals.find((a) => a.id === r.animalIds[0])), r.planName, r.doseNo, r.animalIds.length, r.animalIds.map(tagOf).join(' '), r.series, r.vet, r.note])]
    : [['Turi', 'Birka', 'Guruh', 'Jinsi', "Tug'ilgan sana", 'Zoti', 'Onasi', 'Davlat raqami', 'Holati', 'Chiqim sanasi', "Oxirgi ko'rilgan", 'Oxirgi vazni, kg', 'Tortilgan sana', 'Homilador', "Tug'ishi kutilmoqda", 'Izoh'],
      ...TURLAR.flatMap((t) => st.animals.filter((a) => a.tur === t).sort(tagSort)).map((a) => { const h = a.status === 'bor' ? homilaOf(st, a.id) : null; return [turi(a), a.tag, GROUPS[groupOf(a, a.outDate ?? today)], a.sex === 'e' ? 'Erkak' : "Urg'ochi", a.birth, a.breed, a.damId ? tagOf(a.damId) : '', a.gosId, a.status === 'bor' ? (a.missingSince ? 'Topilmadi' : 'Bor') : OUT[a.status], a.outDate, a.lastSeen, num(weighsOf(st, a.id)[0]?.kg), weighsOf(st, a.id)[0]?.date, h ? 'Ha' : '', h?.kutilgan, a.note]; })];
  return '﻿' + rows.map((r) => r.map(q).join(';')).join('\r\n');
}
