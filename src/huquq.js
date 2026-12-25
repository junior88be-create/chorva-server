// Rollar va huquqlar. Bu faylni ilova ham, server ham ishlatadi: ilova ruxsat yo'q tugmani ko'rsatmaydi,
// server esa har bir o'zgarishni shu jadval bo'yicha tekshiradi (tugmani yashirish yetarli emas).
// Egasi hamma ishni qiladi, rahbar faqat ko'radi. Qolgan uch rolning huquqini egasi o'zgartira oladi.

export const ROL = { egasi: 'Egasi', yurituvchi: 'Ish yurituvchi', yordamchi: 'Yordamchi', chopon: "Cho'pon", rahbar: "Rahbar (faqat ko'radi)" };
export const QISQA = { egasi: 'egasi', yurituvchi: 'ish yurituvchi', yordamchi: 'yordamchi', chopon: "cho'pon", rahbar: 'rahbar' };
export const ROLLAR = Object.keys(ROL);

// Tartibi ekrandagi tartib: kundalik ishdan boshqaruvga qarab.
export const HUQUQ = {
  xatlov: "Xatlov o'tkazish, topilganini belgilash",
  vazn: 'Vazn va foto yozish',
  tugish: "Tug'ilgan qo'zi va buzoqni yozish",
  homila: 'Homiladorlikni belgilash',
  ukol: 'Ukol qilinganini yozish',
  qosh: "Chorva qo'shish",
  tahrir: "Ma'lumot va birkani o'zgartirish",
  chiqim: "Sotildi, so'yildi, o'ldi deb chiqarish",
  reja: "Ukol rejasi va jurnalini o'zgartirish",
  sozlama: 'Ferma sozlamalari',
  xodim: "Yordamchi va cho'pon qo'shish",
};
export const SOZLANADI = ['yurituvchi', 'yordamchi', 'chopon'];
export const STANDART = {
  yurituvchi: Object.keys(HUQUQ),
  yordamchi: ['xatlov', 'vazn', 'tugish', 'homila', 'ukol', 'qosh', 'tahrir'],
  chopon: ['xatlov', 'vazn', 'tugish'],
};

// Egasi saqlagan jadval tekshiriladi: noma'lum rol va huquq tashlab yuboriladi, yo'q rol standartdan olinadi.
export function jadvalTozala(j) {
  const o = {};
  for (const r of SOZLANADI) { const l = j?.[r]; o[r] = Array.isArray(l) ? Object.keys(HUQUQ).filter((k) => l.includes(k)) : [...STANDART[r]]; }
  return o;
}
export function huquqlar(rol, jadval) {
  if (rol === 'egasi') return Object.keys(HUQUQ);
  return SOZLANADI.includes(rol) ? jadvalTozala(jadval)[rol] : [];
}
// Kim kimni qo'sha oladi va rolini o'zgartira oladi.
export const boshqaradi = (rol, h = []) => (rol === 'egasi' ? ROLLAR : h.includes('xodim') ? ['yordamchi', 'chopon'] : []);

// Farq (sinx.js) qaysi huquqlarni talab qiladi. Har bir talab: shulardan bittasi yetadi.
// u: serverdagi joriy nusxa (o'chirilayotgan yozuv nima ekanini bilish uchun).
const KUZATUV = ['missingSince', 'lastSeen'], HOLAT = ['status', 'outDate', 'deregDone'], TUGDI = ['holat', 'yopildi', 'bolalar'];
export function kerak(d, u) {
  const k = [];
  if (!d) return k;
  const q = (...h) => { if (!k.some((x) => x.join() === h.join())) k.push(h); };
  if ('farm' in d || 'onboarded' in d || d.sozlama) q('sozlama');
  const l = d.l ?? {}, a = l.animals;
  if (a) {
    // birka qo'yilmagan yangi hayvon faqat "tug'ildi" oynasidan qo'shiladi
    if (a.yangi?.length) { if (a.yangi.every((x) => x.tagged === false)) q('tugish', 'qosh'); else q('qosh'); }
    if (a.och?.length) {
      const bor = new Map((u?.animals ?? []).map((x) => [x.id, x]));
      if (a.och.every((id) => bor.get(id)?.tagged === false)) q('tugish', 'qosh', 'chiqim'); else q('chiqim');
    }
    for (const { f } of a.ozg ?? []) for (const m of Object.keys(f)) { if (KUZATUV.includes(m)) q('xatlov', 'vazn', 'chiqim'); else if (HOLAT.includes(m)) q('chiqim'); else q('tahrir'); }
  }
  if (l.plans) q('reja');
  if (l.records) { if (l.records.yangi?.length) q('ukol'); if (l.records.ozg?.length || l.records.och?.length) q('reja'); }
  if (l.tallies) q('xatlov');
  if (l.weighs) q('vazn');
  const h = l.homilalar;
  if (h) { // tug'ilgan bolani yozgan odam onaning homiladorligini "tug'di" deb yopadi (va xato bo'lsa, qaytarib ochadi)
    const bor = new Map((u?.homilalar ?? []).map((x) => [x.id, x]));
    const ochiq = (id, f) => !('holat' in f) || f.holat === 'tugdi' || (f.holat === 'bor' && bor.get(id)?.holat === 'tugdi');
    const tugdi = !h.yangi?.length && !h.och?.length && (h.ozg ?? []).every(({ id, f }) => Object.keys(f).every((m) => TUGDI.includes(m)) && ochiq(id, f));
    if (tugdi) q('homila', 'tugish'); else q('homila');
  }
  return k;
}
export const yetmaydi = (d, h, u) => kerak(d, u).filter((alt) => !alt.some((x) => h.includes(x)));
export const yetmasMatn = (y) => `Sizda bu ishga huquq yo'q: ${y.map((alt) => HUQUQ[alt[0]].toLowerCase()).join(', ')}. Fermaning egasiga ayting.`;
