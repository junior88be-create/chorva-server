// Sanalar "YYYY-MM-DD" matni sifatida saqlanadi: vaqt mintaqasi xatosi bo'lmaydi.
const DAY = 86400000;
const p2 = (n) => String(n).padStart(2, '0');
const utc = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = (t) => { const d = new Date(t); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };

export const localDay = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const addDays = (s, n) => fromUtc(utc(s) + n * DAY);
export const diffDays = (a, b) => Math.round((utc(a) - utc(b)) / DAY); // a - b
export function addMonths(s, n) {
  const [y, m, d] = s.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate(); // 31-yanvar + 1 oy = 28-fevral
  return fromUtc(Date.UTC(y, m - 1 + n, Math.min(d, last)));
}
export const maxDay = (...ds) => ds.filter(Boolean).sort().pop() ?? null;
export function ageMonths(birth, today) {
  const [y, m, d] = birth.split('-').map(Number);
  const [Y, M, D] = today.split('-').map(Number);
  return (Y - y) * 12 + (M - m) - (D < d ? 1 : 0);
}
export const atTime = (day, hour, min = 0) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, hour, min); };

const OY = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const HAFTA = ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'];
export function fmtDay(s, today = localDay()) {
  if (!s) return '—';
  const [y, m, d] = s.split('-').map(Number);
  return (Math.abs(diffDays(s, today)) < 300 ? '' : `${y}-yil `) + `${d}-${OY[m - 1]}`;
}
export const weekday = (s) => HAFTA[new Date(utc(s)).getUTCDay()];
