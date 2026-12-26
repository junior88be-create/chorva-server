// Chorva daftari serveri: uydagi kompyuterda ishlaydi.
//  - Telegram'dagi ilovani (tg-www) beradi va uning so'rovlariga javob beradi;
//  - fermaning umumiy bazasini saqlaydi, APK va xodimlarning o'zgarishlarini birlashtiradi;
//  - botni boshqaradi; telefon ulanmagan fermada ukol eslatmasini guruhga o'zi yuboradi.
// Ishga tushirish: npm run server. Birinchi marta oldin: npm run sozla.
// Sinov uchun: node server/server.mjs --tunnelsiz --botsiz
// Uydagi kompyuterda uni ishga.mjs bola jarayon qilib yuritadi: tunnel va GitHub'dan yangilanish o'shanda.
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baza, ROLLAR } from './baza.mjs';
import { apk, initData } from './auth.mjs';
import { bot as botYasa, kodYasa } from './bot.mjs';
import { tunel } from './tunel.mjs';
import { doimiyManzil } from './manzil.mjs';
import { boshmi, holatga, qol, tekshir } from '../src/sinx.js';
import { tgReminders } from '../src/logic.js';
import { boshqaradi, huquqlar, jadvalTozala, yetmaydi, yetmasMatn } from '../src/huquq.js';
import { toCyr } from '../src/translit.js';

const BU = dirname(fileURLToPath(import.meta.url));
export const DATA = process.env.CHORVA_DATA ?? join(homedir(), '.chorva-server');
const arg = new Set(process.argv.slice(2));
if (arg.has('--tekshir')) process.exit(0); // yangilanishdan oldin: barcha fayllar yuklanib, bir-biriga ulanishini tekshirish
const sozFayl = join(DATA, 'sozlama.json');
if (!existsSync(sozFayl)) { console.error("Avval sozlang: npm run sozla"); process.exit(1); }
const cfg = JSON.parse(readFileSync(sozFayl, 'utf8'));
const PORT = Number(process.env.PORT ?? cfg.port ?? 8790);
const ILOVA = resolve(BU, '..', 'tg-www');
const db = baza(DATA);

const log = (s) => { const q = `${new Date().toLocaleString('uz')}  ${s}`; console.log(q); try { appendFileSync(join(DATA, 'server.log'), q + '\n'); } catch {} };
const xavfsiz = (s) => String(s).replace(/bot\d+:[\w-]+/g, 'bot***'); // xato matniga bot kaliti tushib qolmasin

let H = db.holat();
let BAZA = db.kv('id'); if (!BAZA) { BAZA = kodYasa(16); db.kvYoz('id', BAZA); } // baza qayta yaratilsa, qurilmalar buni sezadi
function ozgartir(d, kim) { // farqni bazaga yozadi; o'zgarish bo'lsa true
  const och = Object.values(d.l ?? {}).reduce((n, x) => n + (x.och?.length ?? 0), 0);
  if (och >= 5) db.zaxira(`ochirishdan-oldin-${new Date().toISOString().replace(/[:.]/g, '-')}`, H.u); // ko'p yozuv o'chsa, oldingi holat alohida saqlanadi
  const u = qol(H.u, d);
  if (JSON.stringify(u) === JSON.stringify(H.u)) return false;
  const yangilandi = db.yozHolat(H.rev + 1, u, kim); H = { rev: H.rev + 1, u, yangilandi }; return true;
}
const tr = (s) => (H.u.sozlama?.script === 'kirill' ? toCyr(s) : s);
const jadval = () => { try { return jadvalTozala(JSON.parse(db.kv('huquq') ?? 'null')); } catch { return jadvalTozala(null); } }; // egasi o'zgartirgan huquqlar
let manzil = arg.has('--tunnelsiz') ? `http://127.0.0.1:${PORT}` : db.kv('url');
// Tugmalar ochadigan manzil: odatda o'zgarmaydigan sahifa (manzil.mjs). Botsiz yoki tunnelsiz ishlaganda bulutga yozilmaydi.
const dm = arg.has('--botsiz') || arg.has('--tunnelsiz') ? null : doimiyManzil(cfg.token, { db, log, menyu: (u) => bot.menyu(u), api: process.env.CHORVA_MANZIL_API });
const bot = botYasa(cfg.token, {
  db, tr, log, ferma: () => H.u.farm, url: () => dm?.ochish() ?? manzil,
  guruh(g) { // fermaning egasi botni guruhga qo'shdi yoki bot guruhdan chiqarildi
    const s = H.u.sozlama ?? {};
    if (g.chiqdi) { if (s.tg_chatId === g.id && ozgartir({ sozlama: { tg_chatId: '', tg_chatTitle: '' } }, 'bot')) log('guruh uzildi'); return; }
    if (g.eski) { if (s.tg_chatId === g.eski) ozgartir({ sozlama: { tg_chatId: g.id } }, 'bot'); return; } // guruh supergroup bo'ldi
    ozgartir({ sozlama: { tg_chatId: g.id, tg_chatTitle: g.title, ...(s.tg_eslatma === undefined ? { tg_eslatma: true } : {}) } }, 'bot');
    log('guruh ulandi: ' + g.title);
    bot.yubor(g.id, "✅ Chorva daftari shu guruhga ulandi. Xatlov va ukol hisobotlari shu yerga keladi.").catch((e) => log(xavfsiz(e.message)));
  },
});

// ---------- Kim so'rayapti ----------
function kim(req) {
  const a = req.headers.authorization ?? '';
  if (a.startsWith('tma ')) {
    const r = initData(a.slice(4), cfg.token);
    if (!r) return { xato: 401, matn: 'Telegram imzosi tasdiqlanmadi.' };
    if (r.eskirgan) return { xato: 401, matn: 'Ilova ancha vaqtdan beri ochiq turibdi. Uni yopib, qayta oching.' };
    const u = r.user, ism = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || String(u.id), m = db.azo(u.id);
    if (!m) return { xato: 403, matn: "Siz bu fermaga qo'shilmagansiz.", yoq: true };
    db.korindi(u.id, ism, u.username);
    return { id: u.id, ism, rol: m.rol, qurilma: 'tg' };
  }
  if (a.startsWith('apk ')) return apk(a.slice(4), cfg.token) ? { id: 0, ism: 'Telefon', rol: 'egasi', qurilma: 'apk' } : { xato: 401, matn: 'Telefon imzosi tasdiqlanmadi: telefondagi bot kaliti serverdagidan boshqa.' };
  return { xato: 401, matn: "Kirish ma'lumoti yo'q." };
}

// ---------- Javoblar ----------
function json(req, res, kod, obj) {
  let b = Buffer.from(JSON.stringify(obj)); const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (b.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) { b = gzipSync(b); h['Content-Encoding'] = 'gzip'; }
  res.writeHead(kod, h); res.end(b);
}
const xato = (req, res, kod, matn, qo = {}) => json(req, res, kod, { xato: matn, ...qo });
function tana(req, max) {
  return new Promise((ok, no) => {
    const l = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > max) { no(Object.assign(new Error('Juda katta'), { kod: 413 })); req.destroy(); } else l.push(c); });
    req.on('end', () => ok(Buffer.concat(l))); req.on('error', no);
  });
}
const jsonTana = async (req, max = 8e6) => { try { return JSON.parse((await tana(req, max)).toString('utf8') || '{}'); } catch (e) { throw Object.assign(new Error(e.kod ? e.message : "So'rov o'qilmadi"), { kod: e.kod ?? 400 }); } };

const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
function fayl(req, res, yol) {
  const f = resolve(ILOVA, '.' + (yol === '/' ? '/index.html' : decodeURIComponent(yol)));
  if (!f.startsWith(ILOVA + sep) || !TUR[extname(f)] || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Topilmadi'); }
  const h = { 'Content-Type': TUR[extname(f)], 'Cache-Control': extname(f) === '.woff2' ? 'public, max-age=604800' : 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
  let b = readFileSync(f);
  if (/\.(html|js|css)$/.test(f) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) { b = gzipSync(b); h['Content-Encoding'] = 'gzip'; }
  res.writeHead(200, h); res.end(b);
}

const FOTO = /^\/api\/foto\/([a-z0-9]{6,24})$/;
async function api(req, res, yol) {
  if (yol === '/api/salom') return json(req, res, 200, { ilova: 'chorvadaftari', ok: true });
  const k = kim(req);
  if (k.xato) return xato(req, res, k.xato, k.matn, k.yoq ? { yoq: true, bot: bot.nomi() } : {});
  // h: shu odam qila oladigan ishlar, b: qaysi roldagilarni qo'sha va boshqara oladi
  const h = huquqlar(k.rol, jadval()), b = boshqaradi(k.rol, h), yoza = h.length > 0, egasi = k.rol === 'egasi', M = req.method;

  if (yol === '/api/men' && M === 'GET') return json(req, res, 200, { id: k.id, ism: k.ism, rol: k.rol, huquq: h, boshqaradi: b, ferma: H.u.farm, bot: bot.nomi() });
  if (yol === '/api/holat' && M === 'GET') return json(req, res, 200, { id: BAZA, rev: H.rev, u: H.u, yangilandi: H.yangilandi });

  if (yol === '/api/sinx' && M === 'POST') {
    const { id, rev, d } = await jsonTana(req);
    // Qurilma boshqa (eski) bazaga moslangan: farqi qo'llanmaydi, u serverdagi ro'yxatni olib, o'zidagi yangilarini qo'shadi.
    if (id !== BAZA) return json(req, res, 200, { id: BAZA, rev: H.rev, u: H.u, yangilandi: H.yangilandi, boshqa: true });
    if (!boshmi(d)) {
      if (!yoza) return xato(req, res, 403, "Sizda faqat ko'rish huquqi bor.");
      try { tekshir(d); } catch (e) { return xato(req, res, 400, "O'zgarish o'qilmadi: " + e.message); }
      // Huquqi yetmagan o'zgarish yozilmaydi. 403 emas: ilova "fermaga qo'shilmagansiz" deb yopilib qolmasin,
      // serverdagi ro'yxatni olib, odamga sababini ko'rsatsin.
      const y = yetmaydi(d, h, H.u);
      if (y.length) { log(`rad etildi: ${k.qurilma}:${k.id} ${k.rol}, ${y.map((x) => x[0]).join(', ')}`); return json(req, res, 200, { id: BAZA, rev: H.rev, u: H.u, yangilandi: H.yangilandi, rad: yetmasMatn(y), huquq: h }); }
      ozgartir(d, `${k.qurilma}:${k.id}`);
    }
    return json(req, res, 200, rev === H.rev ? { id: BAZA, rev: H.rev } : { id: BAZA, rev: H.rev, u: H.u, yangilandi: H.yangilandi });
  }

  const fm = yol.match(FOTO);
  if (fm && M === 'GET') { const f = db.fotoYol(fm[1]); if (!existsSync(f)) return xato(req, res, 404, 'Foto yo\'q'); res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' }); return res.end(readFileSync(f)); }
  if (fm && M === 'PUT') { if (!h.includes('vazn')) return xato(req, res, 403, "Foto yuklash huquqi yo'q."); const b = await tana(req, 4e6); if (b[0] !== 0xff || b[1] !== 0xd8) return xato(req, res, 400, 'JPEG emas'); writeFileSync(db.fotoYol(fm[1]), b); return json(req, res, 200, { ok: true }); }
  if (yol === '/api/foto/kerak' && M === 'POST') { const { ids } = await jsonTana(req, 2e5); return json(req, res, 200, { yoq: (Array.isArray(ids) ? ids : []).filter((i) => /^[a-z0-9]{6,24}$/.test(i) && !existsSync(db.fotoYol(i))) }); }

  if (yol === '/api/xabar' && M === 'POST') { // Telegram'dagi ilovada qilingan ish hisoboti guruhga
    if (!yoza) return xato(req, res, 403, "Faqat ko'rish huquqi.");
    const { text } = await jsonTana(req, 2e4), chat = H.u.sozlama?.tg_chatId;
    if (!chat) return xato(req, res, 409, 'Guruh ulanmagan.');
    try { await bot.yubor(chat, `${String(text).slice(0, 3900)}\n— ${k.ism}`); } catch (e) { return xato(req, res, 502, `Telegram qabul qilmadi: ${xavfsiz(e.message)}`); }
    return json(req, res, 200, { ok: true });
  }

  // Xodimlar: egasi hammani boshqaradi; "xodim" huquqi bor ish yurituvchi faqat yordamchi va cho'ponni.
  const xodimYoq = () => xato(req, res, 403, "Xodimlarni boshqarish huquqi yo'q.");
  if (yol === '/api/xodimlar' && M === 'GET') { if (!b.length) return xodimYoq(); db.eskiTakliflar(); return json(req, res, 200, { azolar: db.azolar(), takliflar: db.takliflar().filter((t) => b.includes(t.rol)), bot: bot.nomi(), ...(egasi && { jadval: jadval() }) }); }
  if (yol === '/api/huquq' && M === 'GET') { if (!egasi) return xato(req, res, 403, 'Faqat egasi uchun.'); return json(req, res, 200, { jadval: jadval() }); }
  if (yol === '/api/huquq' && M === 'POST') {
    if (!egasi) return xato(req, res, 403, 'Faqat egasi uchun.');
    const { jadval: j } = await jsonTana(req, 4e3), t = jadvalTozala(j); db.kvYoz('huquq', JSON.stringify(t)); log('huquqlar o\'zgartirildi'); return json(req, res, 200, { jadval: t });
  }
  if (yol === '/api/taklif' && M === 'POST') {
    if (!b.length) return xodimYoq();
    const { rol } = await jsonTana(req, 1e3); if (rol === 'egasi' || !b.includes(rol)) return xato(req, res, 400, 'Rol noto\'g\'ri');
    const nom = bot.nomi(); if (!nom) return xato(req, res, 503, "Bot hali Telegram'ga ulanmadi. Birozdan keyin qayta urining.");
    const kod = kodYasa(14); db.taklifYoz(kod, rol, 7); return json(req, res, 200, { kod, havola: `https://t.me/${nom}?start=${kod}` });
  }
  if (yol === '/api/taklif-ochir' && M === 'POST') {
    if (!b.length) return xodimYoq();
    const { kod } = await jsonTana(req, 1e3), t = db.taklif(String(kod)); if (t && !b.includes(t.rol)) return xodimYoq();
    db.taklifOchir(String(kod)); return json(req, res, 200, { ok: true });
  }
  if (yol === '/api/xodim' && M === 'POST') {
    if (!b.length) return xodimYoq();
    const { id, rol, ochir } = await jsonTana(req, 1e3), a = db.azo(Number(id)); if (!a) return xato(req, res, 404, 'Bunday xodim yo\'q');
    if (!b.includes(a.rol) || (!ochir && !b.includes(rol))) return xodimYoq();
    if (a.rol === 'egasi' && (ochir || rol !== 'egasi') && db.egasiSoni() < 2) return xato(req, res, 409, "Fermada kamida bitta egasi qolishi kerak.");
    if (ochir) db.azoOchir(a.tg_id); else if (ROLLAR.includes(rol)) db.rolYoz(a.tg_id, rol); else return xato(req, res, 400, 'Rol noto\'g\'ri');
    return json(req, res, 200, { ok: true });
  }
  return xato(req, res, 404, "Bunday so'rov yo'q");
}

const server = http.createServer(async (req, res) => {
  const yol = new URL(req.url, 'http://x').pathname;
  if (yol.startsWith('/api/')) { // telefondagi APK boshqa manzildan (https://localhost) so'raydi; kirish sarlavha orqali, cookie yo'q
    res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT'); res.setHeader('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  }
  try { if (yol.startsWith('/api/')) await api(req, res, yol); else if (req.method === 'GET') fayl(req, res, yol); else { res.writeHead(405); res.end(); } }
  catch (e) { log(`${req.method} ${yol}: ${xavfsiz(e.message)}`); if (!res.headersSent) xato(req, res, e.kod ?? 500, e.kod ? e.message : 'Serverda xato'); else res.end(); }
});
server.listen(PORT, '127.0.0.1', () => { log(`server ishga tushdi: http://127.0.0.1:${PORT}`); process.send?.({ tayyor: true }); });

// ---------- Ukol eslatmasi ----------
// Guruhga eslatmani server yuboradi: unda hamma qurilmaning eng yangi ishi bor. Serverga ulangan telefon o'zi yubormaydi.
// Kuniga bitta: qaysi kunniki ketgani bazada eslab qolinadi, kompyuter qayta yoqilsa ham takrorlanmaydi.
async function eslatma() {
  const g = H.u.sozlama ?? {}; if (!g.tg_chatId || g.tg_eslatma === false || arg.has('--botsiz')) return;
  const ketgan = JSON.parse(db.kv('eslatma_ketgan') ?? '[]'), now = Date.now();
  const x = tgReminders(holatga(H.u), new Date()).find((i) => i.at <= now && now < i.until && !ketgan.includes(i.day));
  if (!x) return;
  try { await bot.yubor(g.tg_chatId, x.text); db.kvYoz('eslatma_ketgan', JSON.stringify([...ketgan, x.day].slice(-40))); log('ukol eslatmasi yuborildi: ' + x.day); }
  catch (e) { log('eslatma yuborilmadi: ' + xavfsiz(e.message)); }
}
setInterval(eslatma, 60e3);

// ---------- Bot va tunnel ----------
// Kompyuter yoqilganda internet hali ulanmagan bo'lishi mumkin: bot ulanguncha har 30 soniyada qayta urinadi.
const botBoshla = () => bot.boshla().then((m) => log(`bot: @${m.username}`)).catch((e) => { log('bot ishga tushmadi, 30 soniyadan keyin qayta: ' + xavfsiz(e.message)); setTimeout(botBoshla, 30000); });
if (!arg.has('--botsiz')) botBoshla();
// Yangi internet manzili bazaga va bulutga yoziladi (manzil.mjs). Botning menyu tugmasi o'zgarmaydigan sahifada turadi,
// bulut hali yangi manzilni olmagan bo'lsa tunnelning o'zida. Telegram qabul qilmasa, bot o'zi qayta-qayta urinadi
// va keyin ham tugma to'g'ri manzilda turganini tekshirib turadi (bot.mjs, menyu).
function yangiManzil(u) {
  if (u !== manzil) { manzil = u; db.kvYoz('url', u); log('internet manzili: ' + u); }
  dm?.yangi(u); // server qayta yoqilganda ham: tugma tekshirib turilsin
}
if (process.send) {
  // ishga.mjs ichida: tunnelni u ochadi, shuning uchun server yangilanib qayta yoqilganda ham manzil o'zgarmaydi
  process.on('message', (m) => {
    if (m?.url) yangiManzil(m.url);
    if (m?.toxta) { bot.toxtat(); dm?.toxtat(); server.close(); db.yop?.(); process.exit(0); }
  });
  process.on('disconnect', () => process.exit(0));
} else if (!arg.has('--tunnelsiz')) {
  const exe = [join(DATA, 'cloudflared.exe'), 'cloudflared'].find((x) => x === 'cloudflared' || existsSync(x));
  tunel(exe, PORT, { log, yangiManzil });
}
