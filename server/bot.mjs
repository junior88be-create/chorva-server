// Bot: xabarlarni Telegram'dan o'zi so'rab oladi (getUpdates), shuning uchun botga ochiq manzil kerak emas.
// Vazifasi: taklif havolasi bilan kelganni fermaga qo'shish, ilovani ochish tugmasini berish,
// menyu tugmasini tunnelning hozirgi manziliga yo'naltirish va guruhga xabar yuborish.
import { randomBytes } from 'node:crypto';
import { QISQA } from '../src/huquq.js';

export const ROL_NOMI = { ...QISQA, rahbar: "rahbar (faqat ko'radi)" };
const ALIFBO = 'abcdefghjkmnpqrstuvwxyz23456789';
export const kodYasa = (n = 12) => [...randomBytes(n)].map((b) => ALIFBO[b % ALIFBO.length]).join('');

// Menyu tugmasi: yozilmasa avval daqiqada, 10 urinishdan keyin 5 daqiqada bir qayta yoziladi (to'xtovsiz);
// yozilgandan keyin ham 10 daqiqada bir Telegram'dagi tugma tekshiriladi va boshqa manzilda bo'lsa tuzatiladi.
const MENYU = { qayta: 60e3, keyin: 5 * 60e3, tekshir: 10 * 60e3 };

export function bot(token, { db, ferma, tr, url, log, guruh, menyuVaqt = MENYU }) {
  let men = null, toxta = false;
  let istak = null, yozilgan = null, urinish = 0, taymer = null; // menyu tugmasi: kerakli manzil, Telegram'ga yozilgani
  async function api(method, body) {
    let r; try { r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(65000) }); }
    catch (e) { throw Object.assign(new Error(`Telegram'ga ulanib bo'lmadi: ${e.name}`), { tarmoq: true }); }
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw Object.assign(new Error(`Telegram: ${j.description ?? r.status}`), { status: r.status });
    return j.result;
  }
  const tugma = () => (url() ? { reply_markup: { inline_keyboard: [[{ text: tr('Chorva daftarini ochish'), web_app: { url: url() } }]] } } : {});
  const yubor = (chat_id, text, extra = {}) => api('sendMessage', { chat_id, text: tr(text), ...extra });

  async function ishla(u) {
    const cm = u.my_chat_member;
    if (cm && ['group', 'supergroup'].includes(cm.chat.type)) { // bot guruhga qo'shildi yoki chiqarildi
      const ichida = ['member', 'administrator'].includes(cm.new_chat_member?.status);
      if (!ichida) return guruh({ id: String(cm.chat.id), chiqdi: true });
      if (db.azo(cm.from.id)?.rol === 'egasi') return guruh({ id: String(cm.chat.id), title: cm.chat.title ?? 'Guruh' });
      return yubor(cm.chat.id, "Hisobotlar shu guruhga kelishi uchun botni fermaning egasi qo'shishi kerak.");
    }
    const m = u.message;
    if (m?.migrate_to_chat_id) return guruh({ id: String(m.migrate_to_chat_id), eski: String(m.chat.id) });
    if (!m?.from || m.chat?.type !== 'private') return;
    const f = m.from, ism = [f.first_name, f.last_name].filter(Boolean).join(' ') || f.username || String(f.id);
    const azo = db.azo(f.id); if (azo) db.korindi(f.id, ism, f.username);
    const kod = (m.text ?? '').match(/^\/start\s+([A-Za-z0-9_-]{6,64})/)?.[1];
    const nomi = ferma() || 'ferma';
    if (kod) {
      const t = db.taklif(kod);
      if (!t || t.tugaydi <= new Date().toISOString()) return yubor(f.id, "Bu taklif havolasi eskirgan yoki o'chirilgan. Fermaning egasidan yangisini so'rang.");
      const rol = azo?.rol === 'egasi' ? 'egasi' : t.rol; // egasi taklif bilan pasaymaydi
      db.azoYoz(f.id, ism, f.username, rol); if (t.bir_martalik) db.taklifOchir(kod);
      log(`azo qo'shildi: ${f.id} ${rol}`);
      return yubor(f.id, `Siz «${nomi}» fermasiga ${ROL_NOMI[rol]} sifatida qo'shildingiz. Ilovani pastdagi tugma yoki menyudagi "Chorva daftari" tugmasi bilan oching.`, tugma());
    }
    if (azo) return yubor(f.id, `«${nomi}» fermasining Chorva daftari. Ilovani pastdagi tugma bilan oching.`, tugma());
    return yubor(f.id, `Bu «${nomi}» fermasining Chorva daftari boti. Unda ishlash uchun fermaning egasidan taklif havolasini so'rang.`);
  }

  function menyuRej(ms) { clearTimeout(taymer); if (!toxta) { taymer = setTimeout(menyuQara, ms); taymer.unref?.(); } }
  async function menyuQara() {
    const u = istak; if (toxta || !u) return;
    try {
      if (yozilgan === u) {
        const b = await api('getChatMenuButton', {});
        if (istak !== u) return;
        if (b?.web_app?.url === u) { urinish = 0; return menyuRej(menyuVaqt.tekshir); }
        log(`menyu tugmasi boshqa manzilda (${b?.web_app?.url ?? b?.type ?? "yo'q"}), qayta yoziladi`);
      }
      await api('setChatMenuButton', { menu_button: { type: 'web_app', text: tr('Chorva daftari'), web_app: { url: u } } });
      if (istak !== u) return; // shu orada yangi manzil keldi: uni menyu() o'zi rejalashtirgan
      yozilgan = u; urinish = 0; log('menyu tugmasi: ' + u);
      menyuRej(menyuVaqt.tekshir);
    } catch (e) {
      if (istak !== u) return;
      urinish++;
      if (urinish === 1 || urinish % 10 === 0) log(`menyu tugmasi yangilanmadi (${urinish}-urinish), qayta uriniladi: ${e.message}`); // jurnal to'lib ketmasin
      menyuRej(urinish < 10 ? menyuVaqt.qayta : menyuVaqt.keyin);
    }
  }

  async function aylan() {
    let offset = Number(db.kv('offset') ?? 0);
    while (!toxta) {
      try {
        const l = await api('getUpdates', { offset, timeout: 50, allowed_updates: ['message', 'my_chat_member'] });
        for (const u of l) { offset = u.update_id + 1; db.kvYoz('offset', offset); await ishla(u).catch((e) => log('xabar: ' + e.message)); }
      } catch (e) {
        log('getUpdates: ' + e.message); // 409: boshqa dastur ham shu botdan xabar so'rayapti
        await new Promise((r) => setTimeout(r, e.status === 409 ? 15000 : 5000));
      }
    }
  }

  return {
    api, yubor, kodYasa,
    nomi: () => men?.username ?? db.kv('bot'),
    async boshla() {
      men = await api('getMe'); db.kvYoz('bot', men.username);
      await api('setMyCommands', { commands: [{ command: 'start', description: 'Chorva daftarini ochish' }] }).catch((e) => log(e.message));
      aylan();
      return men;
    },
    // tunnelning yangi manzili: tugma unga o'tguncha va keyin ham shu manzilda tursin
    menyu(manzil) { if (manzil === istak) return; istak = manzil; urinish = 0; menyuRej(0); },
    toxtat() { toxta = true; clearTimeout(taymer); },
  };
}
