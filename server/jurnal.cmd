@echo off
title Chorva daftari serveri - jurnal
echo Server jurnali: malumot\server.log (oxirgi 40 qator, yangilari shu yerda chiqib turadi).
echo Bu oyna faqat ko'rsatadi: yopsangiz ham server ishlashda davom etadi.
echo.
powershell -NoProfile -Command "Get-Content -LiteralPath '%~dp0malumot\server.log' -Encoding UTF8 -Tail 40 -Wait"
pause
