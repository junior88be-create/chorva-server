# Chorva daftari serveri

Telegram'dagi "Chorva daftari" ilovasining uydagi kompyuterda ishlaydigan serveri.
Bu ombor faqat dastur kodini saqlaydi: ferma ma'lumoti, bot kaliti va parollar bu yerda yo'q.

Uydagi kompyuterdagi server (`server/ishga.mjs`) shu omborning `main` tarmog'ini 5 daqiqada bir tekshiradi,
`fayllar.json` dagi sha256 bilan solishtirib o'zgargan fayllarni yuklaydi, yangi versiyani sinab o'rnatadi
va ishlamasa oldingisiga qaytadi. Kod asl loyihadan `npm run chiqar` bilan yig'iladi; bu yerda qo'lda o'zgartirilmaydi.
