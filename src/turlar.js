// Chorva turlari: guruhlari va ekranda ishlatiladigan so'zlari. "bir", "birlar", "poda" ga qo'shimcha to'g'ridan-to'g'ri ulanadi: qo'yning, molni, podaga.
export const T = {
  qoy: {
    nom: "Qo'y", bir: "qo'y", birlar: "qo'ylar", poda: 'Suruv', Bola: "Qo'zi", bola: "qo'zi", bolani: "qo'zini", bolaga: "Qo'ziga", bolalari: "Qo'zilari", bolasini: "Qo'zisini", tugish: "qo'zilash",
    belgi: '🐑', harf: 'Q', maxKg: 250, misol: '48,5', yosh: 'qozi', homilaKun: 150, ota: "Qo'chqorining birkasi", otasi: "Qo'chqori", homilaSoni: 4, guruh: { sovliq: 'Sovliq', qochqor: "Qo'chqor", toqli: "To'qli", qozi: "Qo'zi" },
    birkalar: [['u', 'Sovliqlar birkalari'], ['e', "Qo'chqorlar birkalari"]],
  },
  mol: {
    nom: 'Qoramol', bir: 'mol', birlar: 'mollar', poda: 'Poda', Bola: 'Buzoq', bola: 'buzoq', bolani: 'buzoqni', bolaga: 'Buzoqqa', bolalari: 'Buzoqlari', bolasini: "Buzog'ini", tugish: "tug'ish",
    belgi: '🐄', harf: 'B', maxKg: 1500, misol: '245', yosh: 'buzoq', homilaKun: 283, ota: 'Buqasining birkasi', otasi: 'Buqasi', homilaSoni: 2, guruh: { sigir: 'Sigir', buqa: 'Buqa', tana: 'Tana', buqacha: 'Buqacha', buzoq: 'Buzoq' },
    birkalar: [['e', 'Buqa va buqachalar birkalari'], ['u', 'Sigir va tanalar birkalari']],
  },
};
export const TURLAR = Object.keys(T);
