// Doimiy manzil. Tezkor tunnelning manzili har qayta yoqilganda va har uzilishda o'zgaradi, telefondagi Telegram esa
// menyu tugmasining eski manzilini bir muddat eslab qoladi. Shuning uchun tugmalar hech qachon o'zgarmaydigan sahifani
// ochadi (GitHub Pages: chorva-rahbar/ilova/). U sahifa uy serverining hozirgi manzilini bulutdan (Supabase, manzillar
// jadvali) o'qiydi va ilovani o'sha yerda ochadi. Server har yangi tunnel olganda manzilni bulutga o'zi yozadi.
// Yozish kodi bot kalitidan olinadi: kalitning o'zi kompyuterdan chiqmaydi, bulutda faqat kodning izi (hash) turadi.
// Bulut hali yangi manzilni olmagan bo'lsa (yoki uzoq vaqt javob bermasa), tugmalar tunnelning o'zini ochadi.
import { createHmac } from 'node:crypto';
import { API, KALIT } from '../src/bulut.js';

export const SAHIFA = 'https://junior88be-create.github.io/chorva-rahbar/ilova/';
export const botRaqami = (token) => String(token).split(':')[0];
export const yozishKodi = (token) => createHmac('sha256', String(token)).update('chorva-daftari manzil').digest('hex');
export const sahifa = (token) => `${SAHIFA}?b=${botRaqami(token)}`;

// qayta: yozilmasa avval shuncha kutib qayta urinadi, 10 urinishdan keyin keyin; yangila: yozilgandan keyin ham
// shuncha vaqtda bir qayta yoziladi (bulut bo'sh turib qolmasin); tushish: shuncha urinish yozilmasa, tugmalar tunnelga o'tadi
const VAQT = { qayta: 20e3, keyin: 5 * 60e3, yangila: 6 * 3600e3, tushish: 3 };

export function doimiyManzil(token, { db, log, menyu, api = API, vaqt = VAQT }) {
  const SAH = sahifa(token);
  const bulutda = () => db.kv('bulutda'); // bulutga oxirgi marta muvaffaqiyatli yozilgan tunnel manzili
  let tunnel = db.kv('url'), urinish = 0, taymer = null, toxta = false;
  let ochish = tunnel && bulutda() === tunnel ? SAH : tunnel; // tugmalar ochadigan manzil
  const qoy = (x) => { ochish = x; if (x) menyu(x); };

  function rej(ms) { clearTimeout(taymer); if (!toxta) { taymer = setTimeout(yoz, ms); taymer.unref?.(); } }
  async function yoz() {
    const u = tunnel; if (toxta || !u) return;
    try {
      let r; try { r = await fetch(api + 'manzil_yoz', { method: 'POST', headers: { apikey: KALIT, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_bot: Number(botRaqami(token)), p_kod: yozishKodi(token), p_url: u }), signal: AbortSignal.timeout(20000) }); }
      catch (e) { throw new Error(`bulutga ulanib bo'lmadi: ${e.name}`); }
      if (!r.ok) throw new Error(`bulut javobi ${r.status} ${(await r.json().catch(() => null))?.message ?? ''}`.trim());
      if (tunnel !== u) return; // shu orada yangi manzil keldi: uni yangi() o'zi rejalashtirgan
      if (bulutda() !== u) { db.kvYoz('bulutda', u); log('doimiy manzil yangilandi: tugmalar o\'zgarmaydigan sahifani ochadi'); }
      urinish = 0; if (ochish !== SAH) qoy(SAH);
      rej(vaqt.yangila);
    } catch (e) {
      if (tunnel !== u) return;
      urinish++;
      if (urinish === 1 || urinish % 10 === 0) log(`doimiy manzil bulutga yozilmadi (${urinish}-urinish), qayta uriniladi: ${e.message}`);
      // bulutda eski manzil turibdi: uzoq kutib qolmaslik uchun tugmalar hozircha tunnelning o'zini ochadi
      if (urinish >= vaqt.tushish && bulutda() !== u && ochish !== u) { qoy(u); log('tugmalar hozircha tunnel manzilini ochadi'); }
      rej(urinish < 10 ? vaqt.qayta : vaqt.keyin);
    }
  }

  return {
    ochish: () => ochish,
    yangi(u) { // tunnelning manzili (server qayta yoqilganda ham chaqiriladi)
      if (u !== tunnel) { tunnel = u; if (ochish !== SAH) ochish = u; }
      qoy(ochish); // bot o'zi takrorlanganini sezadi
      urinish = 0; rej(0);
    },
    toxtat() { toxta = true; clearTimeout(taymer); },
  };
}
