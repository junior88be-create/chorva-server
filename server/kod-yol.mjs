// Server kodining qaysi qismi yangilanishi: kod.mjs (yig'ish) ham, ishga.mjs (uydagi kompyuterda yangilash) ham shuni ishlatadi.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const KOD = ['server', 'src', 'tg-www']; // yangilanadigan papkalar (va package.json)
export const xesh = (b) => createHash('sha256').update(b).digest('hex');
// Ildizdagi yordamchi fayllar: GitHub orqali faqat KOD papkalari keladi, shuning uchun ularning nusxasi server/ da turadi
// va ishga.mjs ularni ildizga ko'chiradi (server/dagi nomi -> ildizdagi nomi). doimiy.ps1 ni .cmd lar server/ dan ochadi.
export const YORDAMCHI = { 'doimiy-yoq.cmd': 'Doimiy ishlashni yoqish.cmd', 'doimiy-ochir.cmd': 'Doimiy ishlashni bekor qilish.cmd', 'jurnal.cmd': 'Jurnalni ochish.cmd', 'oqing.txt': "O'qing.txt" };

// papka ichidagi barcha fayllar, nisbiy yo'l bilan ('a/b.js')
export function fayllar(dir, old = '') {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? fayllar(join(dir, n), `${old}${n}/`) : [`${old}${n}`]));
}
