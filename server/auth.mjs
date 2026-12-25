// Kim so'rayapti: Telegram'dagi ilova (Mini App) yoki fermaning telefonidagi APK.
import { createHmac, timingSafeEqual } from 'node:crypto';

const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const teng = (a, b) => { const x = Buffer.from(String(a), 'hex'), y = Buffer.from(String(b), 'hex'); return x.length === 32 && x.length === y.length && timingSafeEqual(x, y); };

// Telegram ilovani ochganda foydalanuvchi ma'lumotini bot kaliti bilan imzolab beradi (initData).
// Tekshirish tartibi: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
export function initData(matn, token, now = Date.now(), muddat = 86400) {
  const p = new URLSearchParams(String(matn)), hash = p.get('hash');
  if (!hash) return null;
  p.delete('hash');
  const qator = [...p].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => `${k}=${v}`).join('\n');
  if (!teng(hmac(hmac('WebAppData', token), qator).toString('hex'), hash)) return null;
  const vaqt = Number(p.get('auth_date'));
  if (!vaqt || now / 1000 - vaqt > muddat) return { eskirgan: true };
  let user; try { user = JSON.parse(p.get('user')); } catch { return null; }
  return user?.id ? { user, vaqt } : null;
}

// Sinovlar uchun: initData'ni Telegram qanday imzolasa, shunday imzolaydi.
export function initDataYasa(token, user, auth_date = Math.floor(Date.now() / 1000)) {
  const p = new URLSearchParams({ auth_date: String(auth_date), query_id: 'AAsinov', user: JSON.stringify(user) });
  const qator = [...p].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  p.set('hash', hmac(hmac('WebAppData', token), qator).toString('hex'));
  return p.toString();
}

// Telefondagi APK bot kalitini biladi, lekin uni yubormaydi: kalit bilan vaqtni imzolab yuboradi.
// Imzo 10 daqiqa amal qiladi.
export const apkImzo = (token, ts) => hmac(token, 'chorva-apk:' + ts).toString('hex');
export function apk(matn, token, now = Date.now()) {
  const [ts, imzo] = String(matn).split('.');
  if (!/^\d{12,14}$/.test(ts ?? '') || Math.abs(now - Number(ts)) > 10 * 60e3) return false;
  return teng(apkImzo(token, ts), imzo);
}
