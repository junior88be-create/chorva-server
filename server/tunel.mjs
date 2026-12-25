// Uydagi kompyuterni internetga chiqaradi: Cloudflare'ning bepul tezkor tunneli (hisob ochish shart emas).
// Kompyuterda port ochilmaydi, router sozlanmaydi: cloudflared o'zi tashqariga ulanadi.
// Manzil (https://...trycloudflare.com) har ishga tushganda yangi bo'ladi: server uni botning menyu tugmasiga yozadi.
import { spawn } from 'node:child_process';

// kechikish: yangi manzil Cloudflare DNS'iga bir necha soniyada tushadi. Undan oldin so'ralsa, "topilmadi" javobi
// kompyuterda (va Telegram'da) bir muddat eslab qolinadi, shuning uchun manzil botga biroz kutib beriladi.
export function tunel(exe, port, { yangiManzil, log, kechikish = 15000, tekshiruv = 60e3, chegara = 2 }) {
  let bola = null, manzil = null, toxta = false, xato = 0, ulandi = false, oxirgiErr = 0;
  function ishga() {
    if (toxta) return;
    // http2 (TCP): QUIC (UDP) ba'zi internet provayderlarida to'siladi yoki uzilib turadi
    bola = spawn(exe, ['tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', `http://127.0.0.1:${port}`], { windowsHide: true });
    ulandi = false;
    const oqi = (b) => {
      const s = String(b);
      // api.trycloudflare.com: cloudflared'ning o'z xizmati, tunnel manzili emas
      const m = s.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
      if (m && m[0] !== manzil) { const u = (manzil = m[0]); xato = 0; setTimeout(() => { if (manzil === u && !toxta) yangiManzil(u); }, kechikish); }
      // manzil olingani hali ulangani emas: Cloudflare bilan aloqa o'rnatilgani va xatolar jurnalga yoziladi
      if (!ulandi && /Registered tunnel connection/.test(s)) { ulandi = true; log("tunnel Cloudflare'ga ulandi"); }
      const err = s.split('\n').find((q) => / ERR /.test(q));
      if (err && Date.now() - oxirgiErr > 60e3) { oxirgiErr = Date.now(); log('cloudflared xatosi: ' + err.replace(/^\S+\s+ERR\s+/, '').slice(0, 200)); }
    };
    bola.stdout.on('data', oqi); bola.stderr.on('data', oqi);
    bola.on('error', (e) => log('cloudflared ishga tushmadi: ' + e.message));
    bola.on('exit', (c) => { bola = null; manzil = null; if (toxta) return; log(`cloudflared to'xtadi (${c}), 10 soniyadan keyin qayta`); setTimeout(ishga, 10000); });
  }
  // Tezkor tunnel ba'zan jim uziladi: daqiqada bir o'zimizni internet orqali tekshiramiz, 2 marta ketma-ket javob bo'lmasa qayta ochamiz.
  const soqchi = setInterval(async () => {
    if (!manzil || !bola) return;
    try { const r = await fetch(manzil + '/api/salom', { signal: AbortSignal.timeout(15000) }); xato = r.ok ? 0 : xato + 1; } catch { xato++; }
    if (xato >= chegara) { log('tunnel javob bermayapti, qayta ochiladi'); xato = 0; bola?.kill(); }
  }, tekshiruv);
  soqchi.unref();
  ishga();
  return { manzil: () => manzil, toxtat() { toxta = true; clearInterval(soqchi); bola?.kill(); } };
}
