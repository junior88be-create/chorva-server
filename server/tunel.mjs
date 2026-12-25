// Uydagi kompyuterni internetga chiqaradi: Cloudflare'ning bepul tezkor tunneli (hisob ochish shart emas).
// Kompyuterda port ochilmaydi, router sozlanmaydi: cloudflared o'zi tashqariga ulanadi.
// Manzil (https://...trycloudflare.com) har ishga tushganda yangi bo'ladi: server uni botning menyu tugmasiga yozadi.
import { spawn } from 'node:child_process';

// kechikish: yangi manzil Cloudflare DNS'iga bir necha soniyada tushadi. Undan oldin so'ralsa, "topilmadi" javobi
// kompyuterda (va Telegram'da) bir muddat eslab qolinadi, shuning uchun manzil botga biroz kutib beriladi.
export function tunel(exe, port, { yangiManzil, log, kechikish = 15000, tekshiruv = 60e3, chegara = 2 }) {
  let bola = null, manzil = null, toxta = false, xato = 0;
  function ishga() {
    if (toxta) return;
    bola = spawn(exe, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], { windowsHide: true });
    // api.trycloudflare.com: cloudflared'ning o'z xizmati, tunnel manzili emas
    const oqi = (b) => { const m = String(b).match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/); if (m && m[0] !== manzil) { const u = (manzil = m[0]); xato = 0; setTimeout(() => { if (manzil === u && !toxta) yangiManzil(u); }, kechikish); } };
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
