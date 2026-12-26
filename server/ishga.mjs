// Uydagi kompyuterda serverni yuritadi ("Serverni ishga tushirish.cmd" shuni ochadi):
//  - cloudflared tunnelini ochadi: server yangilanib qayta yoqilganda ham internet manzili o'zgarmaydi;
//  - server.mjs ni bola jarayon qilib ishga tushiradi va to'xtasa qayta yoqadi;
//  - GitHub'dagi ombordan (yangilanish.json) yangi versiyani 5 daqiqada bir tekshiradi: o'zgargan fayllarni yuklaydi,
//    sha256 bilan solishtiradi, yangi nusxa ishga tushishini sinaydi va o'rniga qo'yadi.
//    Yangi server 1 daqiqa ichida yiqilsa, oldingi versiyaga qaytaradi va o'sha versiyani boshqa olmaydi.
//  - bir vaqtda faqat bitta nusxa ishlaydi: ikkinchisi (masalan, yashirin vazifa ishlab turganda qora oyna ochilsa) kutib turadi.
// Ma'lumotga (malumot/) tegilmaydi. Hamma narsa shu papkaning ichida: boshqa diskka hech narsa yozilmaydi.
import { fork, spawnSync } from 'node:child_process';
import net from 'node:net';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tunel } from './tunel.mjs';
import { fayllar, KOD, xesh, YORDAMCHI } from './kod-yol.mjs';

const arg = new Set(process.argv.slice(2));
if (arg.has('--tekshir')) process.exit(0); // yangilanishdan oldin: fayl yuklanib, importlari ulanishini tekshirish

const ILDIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = (process.env.CHORVA_DATA = process.env.CHORVA_DATA ?? join(ILDIZ, 'malumot'));
const YANGI = join(ILDIZ, 'yangilanish'); // yangi/: yuklangan versiya, eski/: oldingi versiyaning nusxasi
const API = process.env.CHORVA_GITHUB_API ?? 'https://api.github.com';
const RAW = process.env.CHORVA_GITHUB_RAW ?? 'https://raw.githubusercontent.com';
const ORALIQ = Number(process.env.CHORVA_YANGILANISH_ORALIQ ?? 5 * 60e3); // tekshiruvlar orasidagi vaqt, ms
const BOSH = Number(process.env.CHORVA_YANGILANISH_BOSH ?? 60e3); // ishga tushgandan keyin birinchi tekshiruv
const SINOV = 60e3; // yangilangandan keyin shu vaqt ichida server yiqilsa, oldingi versiyaga qaytiladi

const log = (s) => { const q = `${new Date().toLocaleString('uz')}  ${s}`; console.log(q); try { appendFileSync(join(DATA, 'server.log'), q + '\n'); } catch {} };
const oqi = (f, bosh) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return bosh; } };
const versiya = () => oqi(join(ILDIZ, 'versiya.json'), {});
const versiyaYoz = (v) => writeFileSync(join(ILDIZ, 'versiya.json'), JSON.stringify(v, null, 1) + '\n');

const soz = oqi(join(DATA, 'sozlama.json'), null);
if (!soz?.token) { log(`${join(DATA, 'sozlama.json')} topilmadi: server ma'lumoti ko'chirilmagan.`); process.exit(1); }
const PORT = Number(process.env.PORT ?? soz.port ?? 8790);

// ---------- Bitta nusxa ----------
// Bitta bot uchun bitta server: yashirin (Windows vazifasi) va qora oynadagi nusxa birga ishlasa, ikkalasi ham buziladi.
// Qulf: QULF portini band qilish (jarayon o'lsa, Windows uni o'zi bo'shatadi); qulf ulanganga "chorva-qulf" deb javob beradi,
// shuning uchun portni boshqa dastur egallagan bo'lsa, bu bizning nusxa emasligi bilinadi va server baribir ishga tushadi.
// Qulfi yo'q eski nusxa (1.7 va oldingi) esa server portidan taniladi.
// Boshqa nusxa ishlayotgan bo'lsa, shu nusxa u to'xtaguncha kutadi va keyin o'rnini oladi.
const QULF = Number(process.env.CHORVA_QULF_PORT ?? PORT - 1);
const KUT = Number(process.env.CHORVA_QULF_KUT ?? 5000);
const BELGI = 'chorva-qulf';
let qulf = null;
const qulfOl = () => new Promise((ok) => {
  const s = net.createServer((c) => { c.on('error', () => {}); c.end(BELGI + '\n'); });
  s.once('error', () => ok(false)); s.listen(QULF, '127.0.0.1', () => { qulf = s; ok(true); });
});
// port ochiq bo'lsa ulanadi; bilan: qulf javobini kutish (bizning nusxami)
const ulan = (port, bilan) => new Promise((ok) => {
  let m = ''; const c = net.connect(port, '127.0.0.1');
  const tamom = (v) => { clearTimeout(t); c.destroy(); ok(v); }, t = setTimeout(() => tamom(false), 2000);
  c.once('connect', () => { if (!bilan) tamom(true); });
  c.on('data', (d) => { m += d; if (m.includes(BELGI)) tamom(true); });
  c.once('end', () => tamom(m.includes(BELGI))); c.once('error', () => tamom(false));
});
async function navbat() {
  for (let aytildi = false, begona = false; ; await new Promise((r) => setTimeout(r, KUT))) {
    let boshqasi = false;
    if (!(await qulfOl())) {
      if (await ulan(QULF, true)) boshqasi = true;
      else if (!begona) { begona = true; log(`${QULF}-portni boshqa dastur band qilgan: ikkinchi nusxa faqat server portidan tekshiriladi`); }
    }
    if (!boshqasi && !(await ulan(PORT))) return;
    if (qulf) { qulf.close(); qulf = null; }
    if (!aytildi) { aytildi = true; log("server allaqachon ishlayapti (yashirin yoki boshqa oynada). Bu nusxa kutib turadi va u to'xtasa o'rnini oladi; bu oynani yopsangiz ham bo'ladi."); }
  }
}

// ---------- Ildizdagi yordamchi fayllar ----------
// "Serverni ishga tushirish.cmd" ga tegilmaydi: u hozir ishlab turgan bo'lishi mumkin (cmd faylni o'qib boradi).
function yordamchilar() {
  for (const [s, n] of Object.entries(YORDAMCHI)) {
    try { const b = readFileSync(join(ILDIZ, 'server', s)), f = join(ILDIZ, n); if (!existsSync(f) || !readFileSync(f).equals(b)) writeFileSync(f, b); }
    catch (e) { if (e.code !== 'ENOENT') log(`${n} yozilmadi: ${e.message}`); }
  }
}

// ---------- Server (bola jarayon) ----------
let bola = null, url = null, yangilangan = 0;
{ const v = versiya(); if (v.oldingi && Date.now() - Date.parse(v.sana) < SINOV) yangilangan = Date.parse(v.sana); } // ishga tushiruvchining o'zi endi yangilangan bo'lsa

function serverYoq() {
  const b = fork(join(ILDIZ, 'server', 'server.mjs'), arg.has('--botsiz') ? ['--botsiz'] : [], { execArgv: ['--disable-warning=ExperimentalWarning'] });
  bola = b;
  b.on('message', (m) => { if (m?.tayyor) { b.tayyor = true; if (url) b.send({ url }); } });
  b.on('error', () => {});
  b.on('exit', (kod) => {
    if (bola === b) bola = null;
    if (b.ataylab) return; // yangilanish uchun o'zimiz to'xtatdik
    if (yangilangan && Date.now() - yangilangan < SINOV) { log(`yangi versiyadagi server yiqildi (${kod})`); orqaga(); return serverYoq(); }
    log(`server to'xtadi (${kod}), 10 soniyadan keyin qayta`); setTimeout(serverYoq, 10000);
  });
}
function serverToxtat() {
  const b = bola; if (!b) return Promise.resolve();
  b.ataylab = true;
  return new Promise((ok) => {
    b.once('exit', ok);
    try { b.send({ toxta: true }); } catch {}
    setTimeout(() => { try { b.kill(); } catch {} }, 5000).unref();
  });
}

// ---------- Tunnel ----------
let tun = null;
function tunnelOch() {
  if (arg.has('--tunnelsiz')) return;
  const exe = [join(DATA, 'cloudflared.exe'), 'cloudflared'].find((x) => x === 'cloudflared' || existsSync(x));
  tun = tunel(exe, PORT, { log, yangiManzil(u) { url = u; if (bola?.tayyor) bola.send({ url }); } });
}

// ---------- GitHub'dan yangilanish ----------
// Faqat shu yo'llar yangilanadi: server/, src/, tg-www/ ichidagi fayllar va package.json
const toGriYol = (y) => typeof y === 'string' && (y === 'package.json' || (KOD.some((d) => y.startsWith(d + '/')) && y.split('/').every((q) => /^[\w.-]+$/.test(q) && q !== '.' && q !== '..')));
const mavjud = (dir) => [...KOD.flatMap((d) => fayllar(join(dir, d)).map((p) => `${d}/${p}`)), ...(existsSync(join(dir, 'package.json')) ? ['package.json'] : [])];
function yoz(f, b) { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, b); }

async function olish(manzil, accept) {
  const r = await fetch(manzil, { headers: { 'User-Agent': 'chorva-server', ...(accept ? { Accept: accept } : {}) }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return r;
}

// manba papkadagi fayllarni ILDIZ ga qo'yadi; manbada yo'q kod fayllarini o'chiradi
function qoy(manba) {
  const yangi = mavjud(manba);
  for (const y of yangi) yoz(join(ILDIZ, y), readFileSync(join(manba, y)));
  for (const y of mavjud(ILDIZ)) if (!yangi.includes(y)) rmSync(join(ILDIZ, y), { force: true });
}

function orqaga() {
  const v = versiya();
  yangilangan = 0;
  if (!existsSync(join(YANGI, 'eski', 'server', 'server.mjs'))) return log("oldingi versiyaning nusxasi yo'q, qaytarib bo'lmadi");
  qoy(join(YANGI, 'eski'));
  versiyaYoz({ sha: v.oldingi ?? null, sana: new Date().toISOString(), yomon: [...(v.yomon ?? []), v.sha].filter(Boolean).slice(-20) });
  log(`yangi versiya ${String(v.sha).slice(0, 7)} ishlamadi, oldingi versiyaga qaytarildi`);
}

let band = false, oxirgiXato = '', toxtatdik = false;
async function yangilan() {
  const sozl = oqi(join(ILDIZ, 'yangilanish.json'), null);
  if (!sozl?.ombor || band) return;
  band = true; toxtatdik = false;
  try {
    const v = versiya();
    const sha = (await (await olish(`${API}/repos/${sozl.ombor}/commits/${sozl.tarmoq ?? 'main'}`, 'application/vnd.github.sha')).text()).trim();
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('GitHub javobi tushunarsiz');
    if (sha === v.sha || v.yomon?.includes(sha)) { oxirgiXato = ''; return; }
    const xom = (y) => olish(`${RAW}/${sozl.ombor}/${sha}/${y.split('/').map(encodeURIComponent).join('/')}`);
    const { fayllar: royxat } = JSON.parse(await (await xom('fayllar.json')).text());
    if (!Array.isArray(royxat) || !royxat.some((f) => f.yol === 'server/server.mjs') || !royxat.every((f) => toGriYol(f.yol) && /^[0-9a-f]{64}$/.test(f.sha256)))
      throw new Error("fayllar.json noto'g'ri");

    // yangi versiyani to'liq yangilanish/yangi ga yig'amiz: o'zgarmagan fayllar shu yerdan, o'zgarganlari GitHub'dan
    rmSync(join(YANGI, 'yangi'), { recursive: true, force: true });
    const ozgargan = [];
    for (const f of royxat) {
      const joy = join(ILDIZ, f.yol);
      let b = existsSync(joy) ? readFileSync(joy) : null;
      if (!b || xesh(b) !== f.sha256) {
        b = Buffer.from(await (await xom(f.yol)).arrayBuffer());
        if (xesh(b) !== f.sha256) throw new Error(`${f.yol}: yuklangan fayl ro'yxatdagiga mos emas`);
        ozgargan.push(f.yol);
      }
      yoz(join(YANGI, 'yangi', f.yol), b);
    }
    const ketadi = mavjud(ILDIZ).filter((y) => !royxat.some((f) => f.yol === y));
    if (!ozgargan.length && !ketadi.length) { versiyaYoz({ ...v, sha }); oxirgiXato = ''; return; }

    // sinov: yangi nusxadagi fayllar yuklanib, bir-biriga ulanadimi
    for (const f of ['server/server.mjs', 'server/ishga.mjs']) {
      const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(YANGI, 'yangi', f), '--tekshir'], { encoding: 'utf8', timeout: 30000 });
      if (r.status !== 0) {
        versiyaYoz({ ...v, yomon: [...(v.yomon ?? []), sha].slice(-20) });
        throw new Error(`yangi versiya ${sha.slice(0, 7)} sinovdan o'tmadi (${f}): ${String(r.stderr || r.error?.message || '').split('\n').filter(Boolean).slice(0, 2).join(' | ')}`);
      }
    }

    // o'rniga qo'yish: avval hozirgi versiyaning nusxasi
    await serverToxtat(); toxtatdik = true;
    rmSync(join(YANGI, 'eski'), { recursive: true, force: true });
    for (const y of mavjud(ILDIZ)) { mkdirSync(dirname(join(YANGI, 'eski', y)), { recursive: true }); copyFileSync(join(ILDIZ, y), join(YANGI, 'eski', y)); }
    qoy(join(YANGI, 'yangi'));
    versiyaYoz({ sha, sana: new Date().toISOString(), oldingi: v.sha ?? null, yomon: v.yomon ?? [] });
    log(`yangilandi: ${v.sha ? v.sha.slice(0, 7) : '?'} -> ${sha.slice(0, 7)} (${ozgargan.length} fayl o'zgardi${ketadi.length ? `, ${ketadi.length} fayl olib tashlandi` : ''})`);
    oxirgiXato = '';
    yordamchilar();
    if (ozgargan.some((y) => y === 'server/ishga.mjs' || y === 'server/tunel.mjs' || y === 'server/kod-yol.mjs')) {
      log('ishga tushiruvchi ham yangilandi, qayta yoqiladi');
      tun?.toxtat();
      process.exit(75); // .cmd buni ko'rib, darhol qayta ishga tushiradi
    }
    yangilangan = Date.now();
    serverYoq();
  } catch (e) {
    const m = `yangilanish: ${e.message}`;
    if (m !== oxirgiXato) log(m); // internet yo'q paytida jurnal har 5 daqiqada bir xil xato bilan to'lmasin
    oxirgiXato = m;
    if (toxtatdik && !bola) serverYoq(); // o'rniga qo'yish chala qolsa ham server ishlab tursin
  } finally { band = false; }
}

await navbat();
yordamchilar();
const v0 = versiya();
log(`Chorva daftari serveri ishga tushmoqda${v0.sha ? ` (versiya ${v0.sha.slice(0, 7)})` : ''}`);
tunnelOch();
serverYoq();
setTimeout(() => { yangilan(); setInterval(yangilan, ORALIQ); }, BOSH);
