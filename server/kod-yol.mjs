// Server kodining qaysi qismi yangilanishi: kod.mjs (yig'ish) ham, ishga.mjs (uydagi kompyuterda yangilash) ham shuni ishlatadi.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const KOD = ['server', 'src', 'tg-www']; // yangilanadigan papkalar (va package.json)
export const xesh = (b) => createHash('sha256').update(b).digest('hex');

// papka ichidagi barcha fayllar, nisbiy yo'l bilan ('a/b.js')
export function fayllar(dir, old = '') {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? fayllar(join(dir, n), `${old}${n}/`) : [`${old}${n}`]));
}
