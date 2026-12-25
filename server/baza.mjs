// Fermaning bazasi: bitta SQLite fayl (Node.js ichida bor, alohida dastur o'rnatilmaydi).
// Fotolar alohida papkada fayl bo'lib turadi. Har kuni holatning bitta nusxasi zaxira papkasiga yoziladi (60 kun).
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { boshNusxa } from '../src/sinx.js';
import { localDay } from '../src/dates.js';
import { ROLLAR } from '../src/huquq.js';

export { ROLLAR };

export function baza(papka) {
  mkdirSync(join(papka, 'foto'), { recursive: true }); mkdirSync(join(papka, 'zaxira'), { recursive: true });
  const db = new DatabaseSync(join(papka, 'chorva.db'));
  db.exec(`pragma journal_mode = wal; pragma synchronous = normal; pragma busy_timeout = 3000;
    create table if not exists holat (id integer primary key check (id = 1), rev integer not null, json text not null, yangilandi text);
    create table if not exists azolar (tg_id integer primary key, ism text not null default '', username text, rol text not null, qoshildi text not null, korindi text);
    create table if not exists takliflar (kod text primary key, rol text not null, yaratildi text not null, tugaydi text not null, bir_martalik integer not null default 0);
    create table if not exists kv (k text primary key, v text);
    create table if not exists jurnal (id integer primary key autoincrement, vaqt text not null, kim text, rev integer, hajm integer);
    -- 1.7 gacha bitta "xodim" roli bor edi: u endi yordamchi (huquqlari bir xil)
    update azolar set rol = 'yordamchi' where rol = 'xodim'; update takliflar set rol = 'yordamchi' where rol = 'xodim';`);
  const q = (sql) => db.prepare(sql), hozir = () => new Date().toISOString();

  const h = {
    holat() { const r = q('select rev, json, yangilandi from holat where id = 1').get(); return r ? { rev: r.rev, u: JSON.parse(r.json), yangilandi: r.yangilandi } : { rev: 0, u: boshNusxa(), yangilandi: null }; },
    yozHolat(rev, u, kim) {
      const json = JSON.stringify(u), vaqt = hozir(), kun = localDay();
      const f = join(papka, 'zaxira', `${kun}.json`);
      if (!existsSync(f)) { // kunning birinchi o'zgarishidan oldingi holat
        const eski = q('select json from holat where id = 1').get(); if (eski) writeFileSync(f, eski.json);
        for (const x of readdirSync(join(papka, 'zaxira')).filter((f) => /^\d{4}-/.test(f)).sort().slice(0, -60)) rmSync(join(papka, 'zaxira', x));
      }
      q('insert into holat (id, rev, json, yangilandi) values (1, ?, ?, ?) on conflict (id) do update set rev = excluded.rev, json = excluded.json, yangilandi = excluded.yangilandi').run(rev, json, vaqt);
      q('insert into jurnal (vaqt, kim, rev, hajm) values (?, ?, ?, ?)').run(vaqt, kim, rev, json.length);
      return vaqt;
    },
    azo: (id) => q('select * from azolar where tg_id = ?').get(id),
    azolar: () => q("select * from azolar order by case rol when 'egasi' then 0 when 'yurituvchi' then 1 when 'yordamchi' then 2 when 'chopon' then 3 else 4 end, qoshildi").all(),
    egasiSoni: () => q("select count(*) n from azolar where rol = 'egasi'").get().n,
    azoYoz(id, ism, username, rol) {
      q(`insert into azolar (tg_id, ism, username, rol, qoshildi, korindi) values (?, ?, ?, ?, ?, ?)
         on conflict (tg_id) do update set ism = excluded.ism, username = excluded.username, rol = excluded.rol`).run(id, ism, username ?? null, rol, hozir(), hozir());
    },
    korindi(id, ism, username) { q('update azolar set korindi = ?, ism = ?, username = ? where tg_id = ?').run(hozir(), ism, username ?? null, id); },
    rolYoz: (id, rol) => q('update azolar set rol = ? where tg_id = ?').run(rol, id),
    azoOchir: (id) => q('delete from azolar where tg_id = ?').run(id),
    taklif: (kod) => q('select * from takliflar where kod = ?').get(kod),
    takliflar: () => q("select * from takliflar where tugaydi > ? and rol != 'egasi' order by yaratildi desc").all(hozir()),
    taklifYoz(kod, rol, kun = 7, birMartalik = false) { q('insert into takliflar (kod, rol, yaratildi, tugaydi, bir_martalik) values (?, ?, ?, ?, ?)').run(kod, rol, hozir(), new Date(Date.now() + kun * 864e5).toISOString(), birMartalik ? 1 : 0); },
    taklifOchir: (kod) => q('delete from takliflar where kod = ?').run(kod),
    eskiTakliflar: () => q('delete from takliflar where tugaydi <= ?').run(hozir()),
    kv: (k) => q('select v from kv where k = ?').get(k)?.v ?? null,
    kvYoz: (k, v) => q('insert into kv (k, v) values (?, ?) on conflict (k) do update set v = excluded.v').run(k, v == null ? null : String(v)),
    fotoYol: (id) => join(papka, 'foto', `${id}.jpg`),
    zaxira(nom, u) { // qo'shimcha nusxa; bunday nusxalardan oxirgi 20 tasi qoladi
      writeFileSync(join(papka, 'zaxira', `${nom}.json`), JSON.stringify(u));
      for (const x of readdirSync(join(papka, 'zaxira')).filter((f) => f.startsWith('ochirishdan-oldin-')).sort().slice(0, -20)) rmSync(join(papka, 'zaxira', x));
    },
    yop: () => db.close(),
  };
  return h;
}
