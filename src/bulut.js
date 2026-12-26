// Rahbar uchun bulut. Ferma nusxasi Supabase bazasiga boradi, rahbar uni internetdagi sahifada faqat ko'radi.
// Ikkala kodni telefonning o'zi yaratadi, bazada faqat ularning izi (hash) saqlanadi.
// Yozish kodi shu telefondan chiqmaydi va zaxira faylga ham qo'shilmaydi.
// Baza tuzilmasi: bulut/baza.sql. Rahbar sahifasi: rahbar/.
export const API = 'https://ojqlvsigkakgnecrhrnz.supabase.co/rest/v1/rpc/';
export const KALIT = 'sb_publishable_WM3lRwmiR6NeatWq7nr0Fg_jwu0j02z'; // ochiq kalit: jadvallarga emas, faqat kod tekshiradigan funksiyalarga kiradi
export const SAHIFA = 'https://junior88be-create.github.io/chorva-rahbar/';

export const bosh = () => ({ id: '', yozish: '', oqish: '', oxirgi: null, xato: null, iz: '', suratlar: [] });

const HARF = 'abcdefghjkmnpqrstuvwxyz23456789'; // o/0 va l/1 kabi adashtiriladigan belgilar yo'q
export function tasodif(n) {
  let s = '';
  while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < 248 && s.length < n) s += HARF[b % 31]; // 248 = 31 * 8: teng taqsimot
  return s;
}
export const kodTozala = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const kodKorinish = (k) => (k.match(/.{1,4}/g) ?? []).join('-');
export const havola = (b) => `${SAHIFA}#${kodKorinish(b.oqish)}`;
function uuid() {
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export async function rpc(fn, body) {
  let r; try { r = await fetch(API + fn, { method: 'POST', headers: { apikey: KALIT, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw Object.assign(new Error("Internet yo'q. Ulanganda o'zi yuboriladi."), { offline: true }); }
  const j = await r.json().catch(() => null);
  if (!r.ok) {
    const m = j?.message;
    throw Object.assign(new Error(m === 'kod_xato' ? "Bulutdagi nusxa topilmadi. Bulutni o'chirib, qayta yoqing." : m === 'juda_katta' ? "Ma'lumot bulutga sig'madi." : `Bulut javob bermadi (${m ?? r.status}). Keyinroq o'zi qayta urinadi.`), { status: r.status, kod: m });
  }
  return j;
}

// Bulutga boradigan nusxa: Telegram kaliti va bulut kodlari kirmaydi.
export function nusxa(st) {
  const { settings: s, ...rest } = st;
  return JSON.stringify({ ...rest, settings: { ...s, tg: { chatTitle: s.tg?.chatId ? s.tg.chatTitle : '', eslatma: !!s.tg?.eslatma }, bulut: undefined } });
}
export function b64(buf) { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }
async function iz(text) {
  if (crypto.subtle) return b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return `${h >>> 0}:${text.length}`;
}
// Siqilgan nusxa 10 barobar kichik: mobil internet kam sarflanadi.
export async function siq(text) {
  if (typeof CompressionStream === 'undefined') return 'js:' + text;
  return 'gz:' + b64(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}

// Har bir bor molning eng oxirgi fotosi bulutda turadi, eskilari o'chiriladi.
export function kerakSuratlar(st) {
  const bor = new Set(st.animals.filter((a) => a.status === 'bor').map((a) => a.id)), m = new Map();
  for (const w of st.weighs) if (w.photo && bor.has(w.animalId)) { const o = m.get(w.animalId); if (!o || w.date > o.date) m.set(w.animalId, w); }
  return [...m.values()].map((w) => w.photo);
}
async function kichik(blob) { // eng uzun tomoni 360 px, taxminan 25 KB
  const b = await createImageBitmap(blob);
  try {
    const k = Math.min(1, 360 / Math.max(b.width, b.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * k), height: Math.round(b.height * k) });
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error('Foto kichraytirilmadi.'))), 'image/jpeg', 0.72));
  } finally { b.close(); }
}

// ---------- Yuborish ----------
let o = null; // { st: () => S.st, saqla, getPhoto, yangilandi }
export const ulash = (opts) => { o = opts; };
let ish = null, yana = false, taymer = 0;
const topilmadi = new Set(); // telefonda o'chib ketgan fotolar qayta-qayta qidirilmaydi
export const kutmoqda = () => !!taymer || !!ish;

// Har o'zgarishdan keyin bir necha soniya kutiladi: ketma-ket bosishlar bitta yuborishga yig'iladi.
export function navbat(ms = 6000) { if (!o?.st().settings.bulut?.id) return; clearTimeout(taymer); taymer = setTimeout(() => { taymer = 0; yubor(); }, ms); }
export function hozir() { if (taymer) { clearTimeout(taymer); taymer = 0; yubor(); } }

export async function yubor() {
  const st = o?.st(), b = st?.settings.bulut; if (!b?.id) return;
  if (ish) { yana = true; return ish; }
  ish = (async () => {
    try {
      const text = nusxa(st), h = await iz(text);
      if (h !== b.iz) {
        const holat = await siq(JSON.stringify({ app: 'chorvadaftari', v: 1, at: new Date().toISOString(), state: JSON.parse(text) }));
        b.oxirgi = await rpc('ferma_yoz', { p_id: b.id, p_yozish: b.yozish, p_holat: holat, p_nom: st.farm });
        b.iz = h; b.xato = null; o.saqla(); o.yangilandi?.();
      }
      const kerak = kerakSuratlar(st), bor = new Set(b.suratlar), qoldi = kerak.filter((id) => !bor.has(id) && !topilmadi.has(id));
      for (const id of qoldi.slice(0, 15)) { // qolgani keyingi safar
        const blob = await o.getPhoto(id).catch(() => null); if (!blob) { topilmadi.add(id); continue; }
        await rpc('surat_yoz', { p_id: b.id, p_yozish: b.yozish, p_surat: id, p_data: b64(await (await kichik(blob)).arrayBuffer()) });
        b.suratlar.push(id); o.saqla();
      }
      if (qoldi.length > 15) yana = true;
      const set = new Set(kerak);
      if (b.suratlar.some((id) => !set.has(id))) { b.suratlar = b.suratlar.filter((id) => set.has(id)); await rpc('surat_tozala', { p_id: b.id, p_yozish: b.yozish, p_qoldir: b.suratlar }); o.saqla(); }
      if (b.xato) { b.xato = null; o.saqla(); o.yangilandi?.(); }
    } catch (e) {
      console.error('bulut', e);
      if (!e.offline && b.xato !== e.message) { b.xato = e.message; o.saqla(); o.yangilandi?.(); }
    }
  })();
  try { await ish; } finally { ish = null; }
  if (yana) { yana = false; return yubor(); }
}

// ---------- Yoqish, kodni almashtirish, o'chirish ----------
export async function yoq(st) {
  const b = { ...bosh(), id: uuid(), yozish: tasodif(32), oqish: tasodif(16) };
  await rpc('ferma_yarat', { p_id: b.id, p_yozish: b.yozish, p_oqish: b.oqish, p_nom: st.farm });
  st.settings.bulut = b; o?.saqla(); await yubor(); return b;
}
export async function yangiKod(st) {
  const b = st.settings.bulut, k = tasodif(16);
  await rpc('ferma_rahbar_kodi', { p_id: b.id, p_yozish: b.yozish, p_oqish: k });
  b.oqish = k; o?.saqla(); return k;
}
export async function ochir(st) {
  const b = st.settings.bulut;
  try { await rpc('ferma_ochir', { p_id: b.id, p_yozish: b.yozish }); } catch (e) { if (e.kod !== 'kod_xato') throw e; } // allaqachon o'chgan
  clearTimeout(taymer); taymer = 0; st.settings.bulut = bosh(); o?.saqla();
}
