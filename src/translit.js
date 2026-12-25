// Interfeys lotincha yoziladi, kirillcha ko'rinishi shu yerda hosil bo'ladi.
const WORDS = { vaksina: 'вакцина', sentabr: 'сентябрь', oktabr: 'октябрь', noyabr: 'ноябрь', dekabr: 'декабрь', yanvar: 'январь', fevral: 'февраль', aprel: 'апрель', iyun: 'июнь', iyul: 'июль' };
const PAIRS = [["yo'", 'йў'], ["o'", 'ў'], ["g'", 'ғ'], ['sh', 'ш'], ['ch', 'ч'], ['ts', 'ц'], ['yo', 'ё'], ['yu', 'ю'], ['ya', 'я'], ['ye', 'е']];
const ONE = { a: 'а', b: 'б', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', "'": 'ъ' };
const up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const KEEP = /^(Telegram|BotFather|Excel|SMS)$/;

function word(w) {
  if (KEEP.test(w)) return w;
  const low = w.toLowerCase(), cap = w[0] !== low[0];
  for (const k in WORDS) if (low.startsWith(k)) { const rest = low.slice(k.length); let r = WORDS[k]; if (rest && r.endsWith('ь')) r = r.slice(0, -1); r += rest ? word(rest) : ''; return cap ? up(r) : r; }
  let out = '', i = 0;
  while (i < low.length) {
    const pair = PAIRS.find(([k]) => low.startsWith(k, i));
    if (pair) { out += pair[1]; i += pair[0].length; continue; }
    out += low[i] === 'e' && i === 0 ? 'э' : ONE[low[i]] ?? low[i]; i++;
  }
  return cap ? up(out) : out;
}
export const toCyr = (s) => s.replace(/[‘’ʻʼ`]/g, "'").replace(/[A-Za-z][A-Za-z']*/g, word);
