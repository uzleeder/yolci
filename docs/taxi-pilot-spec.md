# Yölçi (taksi ilovasi) — pilot uchun texnik topshiriq

> Eslatma (2026-12-14): bu hujjat Yölçi hali T-Port ichida boʻlgan paytda yozilgan. Endi Yölçi alohida
> loyiha (oʻz API, bazasi va ilovasi bilan); matndagi «T-Port» Yölçi deb oʻqilsin. Kirish endi SMS kod orqali.

Holati: **qoralama, koʻrib chiqish uchun** (2026-12-14). Bu hujjat kod yozishdan oldingi kelishuv:
nimalar quriladi, qanday ishlaydi va pilotni haqiqiy odamlar bilan boshlashdan oldin nimalar hal
qilinishi shart.

## 0. Qabul qilingan qarorlar

| Masala | Qaror |
|---|---|
| Transport turi | Hozircha faqat **taksi** (shaharlararo va tumanlararo). Poyezd, avtobus, aviareyslar havolalari saytda qoladi, lekin yangi ish faqat taksi boʻyicha. |
| Hudud | **Sariosiyo → Surxondaryo** (viloyatning barcha tumanlari) va **Surxondaryo → butun respublika**. |
| Safar turi | **Ikkalasi ham:** haydovchi safar eʼlon qiladi (yoʻlovchi joy band qiladi) *va* yoʻlovchi soʻrov yuboradi (haydovchilar narx taklif qiladi). |
| Roʻyxatdan oʻtish | **Telegram orqali:** telefon raqami Telegram bot orqali tasdiqlanadi. |
| Toʻlov | **Click, Uzum Pay, Google Pay, Apple Pay.** |
| Birinchi versiyada yoʻq | Avtomatik dispatch, murakkab AI, boshqa transport integratsiyalari, jonli xarita kuzatuvi. |

Bu bilan T-Port mahsulot modeli oʻzgaradi: hozir T-Port faqat provayder saytlariga havola beradi
(`docs/no-demo-data.md`); taksi pilotida esa T-Port oʻzi buyurtma, haydovchi va (rejaga koʻra)
toʻlovni boshqaradi. Shu sabab quyidagi 1-boʻlimdagi masalalar dasturlashdan koʻra muhimroq.

## 1. Haqiqiy odamlar bilan sinashdan oldin hal qilinishi shart

Bular kod bilan hal boʻlmaydi; yurist, bank yoki toʻlov tizimi bilan kelishuv kerak. Dasturni
ular bilan parallel quramiz, lekin **haqiqiy yoʻlovchi va haydovchi faqat shular hal boʻlgach
qoʻshiladi.**

1. **Shaxsiy maʼlumotlar qayerda saqlanadi.** Telefon raqamlari, ismlar, haydovchilarning
   hujjat rasmlari — shaxsiy maʼlumot. Bilishimcha, Oʻzbekiston qonunchiligi fuqarolarning shaxsiy
   maʼlumotlarini Oʻzbekistondagi serverlarda saqlashni talab qiladi ("Shaxsiy maʼlumotlar
   toʻgʻrisida"gi qonun, 27¹-modda). Hozirgi sayt Vercel va Supabaseʼda, yaʼni xorijda. Yurist
   tasdiqlasin; talab tasdiqlansa, taksi qismining bazasi va fayllari Oʻzbekistondagi hostingga
   koʻchadi.
2. **Taksi faoliyati talablari.** Haydovchidan qaysi hujjatlar majburiy (haydovchilik guvohnomasi,
   texpasport, taksi litsenziyasi yoki oʻzini oʻzi band qilgan shaxs maqomi va boshqalar) va
   platformaning oʻziga qanday talablar borligini yurist aniqlasin. 6-boʻlimdagi hujjatlar
   roʻyxati shunga qarab yakunlanadi.
3. **Toʻlov shartnomalari.** Har bir toʻlov tizimi bilan merchant shartnomasi kerak, buning uchun
   yuridik shaxs (MChJ yoki YaTT) va bank hisobi zarur:
   * **Click** va **Uzum Pay** — ularning merchant boʻlimi orqali shartnoma; test kalitlari shartnoma
     jarayonida beriladi.
   * **Google Pay** va **Apple Pay** — toʻgʻridan-toʻgʻri ulanmaydi; ularni qoʻllaydigan ekvayring
     (bank yoki toʻlov provayderi) orqali ishlaydi. Oʻzbekistonda qaysi ekvayer va qaysi kartalar
     bilan ishlashini bank bilan aniqlash kerak. Apple Pay saytda asosan Safariʼda ishlaydi va
     sayt domeni Appleʼda tasdiqlanishi kerak.
4. **Pul kimning hisobiga tushadi.** Ikki yoʻl bor, biri tanlanadi:
   * **A. Yoʻlovchi T-Portʼga toʻlaydi, T-Port haydovchiga oʻtkazadi.** Qulay, lekin T-Port pul
     vositachisi boʻladi: soliq, hisob-kitob va qaytarishlar uchun javobgarlik.
   * **B. Yoʻlovchi oldindan faqat band qilish haqini (yoki komissiyani) T-Portʼga toʻlaydi, safar
     narxini haydovchiga beradi.** Pul oqimi soddaroq.
   Shartnomalar tayyor boʻlguncha pilotni **"haydovchiga naqd"** varianti bilan boshlash mumkin —
   bu faqat tavsiya, qarorni siz qabul qilasiz.

## 2. Rollar

| Rol | Kim | Nima qila oladi |
|---|---|---|
| Yoʻlovchi | Telegram orqali kirgan har kim | Safar qidirish va joy band qilish, soʻrov yuborish, takliflarni tanlash, toʻlash, baho va shikoyat |
| Haydovchi | Hujjatlari admin tomonidan tasdiqlangan foydalanuvchi | Safar eʼlon qilish, soʻrovlarga taklif yuborish, band qilishlarni tasdiqlash, safar holatini yangilash, daromad tarixi |
| Admin | T-Port xodimi (roʻyxat qoʻlda beriladi) | Haydovchilarni tasdiqlash, buyurtmalar nazorati, tariflar, shikoyatlar, statistika |

Bir odam ham yoʻlovchi, ham haydovchi boʻlishi mumkin (bitta akkaunt, haydovchi profili alohida).

## 3. Geografiya

* Joylar mavjud maʼmuriy katalogdan olinadi (`backend/app/data/administrative.py`): viloyat va
  tumanlar, masalan `district-surxondaryo-sariosiyo`.
* **Ruxsat etilgan yoʻnalishlar:** joʻnash joyi Surxondaryo viloyatida, borish joyi
  respublikaning istalgan tumani yoki shahri. Sariosiyodan viloyat ichidagi yoʻnalishlar —
  pilotning asosiy qismi.
* **Taxmin (tasdiqlansin):** qaytish safarlari (masalan, Toshkent → Sariosiyo) ham ruxsat
  etiladi, yaʼni safarning **kamida bir uchi Surxondaryoda** boʻlishi kifoya. Haydovchi boshqa
  viloyatdan boʻsh qaytmasin.
* **Olib ketish joyi:** tuman ichida aniq joy (masalan, "Sariosiyo, markaziy pyatak") —
  admin roʻyxat yuritadi, haydovchi yoki yoʻlovchi qoʻshimcha izoh yozishi mumkin.
* Birinchi versiyada xarita yoʻq: joy roʻyxatdan tanlanadi.

## 4. Ikki ish rejimi

### A. Haydovchi eʼlon qilgan safar (joy band qilish)

1. Haydovchi eʼlon beradi: qayerdan, qayerga, joʻnash vaqti (yoki vaqt oraligʻi), boʻsh joylar
   soni, **bir joy narxi**, olib ketish joyi, mashina, yuk boʻyicha izoh.
2. Yoʻlovchi mos safarlarni koʻradi: vaqt, narx, boʻsh joylar, haydovchi reytingi, mashina.
3. Yoʻlovchi N ta joy band qiladi → haydovchi tasdiqlaydi (yoki 10 daqiqada javob bermasa
   band qilish bekor boʻladi) → toʻlov → **tasdiqlangan**.
4. Joʻnashdan oldin ikkala tomonga eslatma (Telegram).

### B. Yoʻlovchi soʻrovi (narx takliflari)

1. Yoʻlovchi soʻrov yuboradi: qayerdan, qayerga, sana va vaqt oraligʻi, joylar soni yoki
   **butun mashina**, xohlagan narx (ixtiyoriy), izoh.
2. Shu yoʻnalishdagi tasdiqlangan haydovchilarga Telegram orqali xabar boradi.
3. Haydovchilar **taklif** yuboradi: narx va joʻnash vaqti. Taklif muddati cheklangan.
4. Yoʻlovchi bitta taklifni tanlaydi → toʻlov → **tasdiqlangan**; qolgan takliflar yopiladi.

Ikkala rejim oxirida bir xil narsa paydo boʻladi: **band qilish** (booking) — kim, qaysi safar,
nechta joy, narx, toʻlov holati. Safar holati, bekor qilish, baho va shikoyat ikkala rejimda bir xil.

## 5. Holatlar

* **Safar (trip):** `qoralama → eʼlon qilingan → toʻla (joy qolmagan) → yoʻlda → yakunlangan`,
  har qanday holatdan `bekor qilingan`.
* **Band qilish (booking):** `kutilmoqda (haydovchi tasdigʻi) → toʻlov kutilmoqda → tasdiqlangan →
  yakunlangan`; `rad etilgan`, `muddati oʻtgan`, `yoʻlovchi bekor qildi`, `haydovchi bekor qildi`,
  `kelmadi`.
* **Soʻrov (ride request):** `ochiq → taklif tanlandi → yopilgan`; `muddati oʻtgan`, `bekor qilingan`.
* **Taklif (offer):** `yuborilgan → qabul qilingan / rad etilgan / muddati oʻtgan / qaytarib olingan`.
* **Toʻlov (payment):** `yaratilgan → kutilmoqda → toʻlangan`; `muvaffaqiyatsiz`, `qaytarilgan`
  (toʻliq yoki qisman).

Har bir holat oʻzgarishi kim, qachon va nima sababdan oʻzgartirgani bilan jurnalga yoziladi.

## 6. Haydovchini tekshirish

1. Haydovchi profil toʻldiradi: F.I.Sh., mashina (rusumi, rangi, davlat raqami, oʻrinlar soni).
2. Hujjat rasmlarini yuklaydi (roʻyxat 1-boʻlim 2-banddan keyin yakunlanadi): haydovchilik
   guvohnomasi, texpasport, mashina rasmi, haydovchi rasmi va zarur boʻlsa litsenziya.
3. Admin tekshiradi: **tasdiqlash** yoki sababi bilan **rad etish**. Hujjat muddati tugasa
   profil avtomatik toʻxtatiladi.
4. Tasdiqlanmagan haydovchi safar eʼlon qila olmaydi va taklif yubora olmaydi.

Hujjat rasmlari ochiq havolada saqlanmaydi: faqat admin koʻradi, har koʻrish jurnalga yoziladi.

## 7. Narx va tariflar

* Narxni haydovchi belgilaydi (bir joy yoki butun mashina uchun).
* Admin har yoʻnalish guruhi uchun **eng kam va eng koʻp narx** chegarasini beradi (masalan,
  Sariosiyo → Termiz uchun bir joy narxi oraligʻi). Chegaradan tashqari narx qabul qilinmaydi.
* T-Port komissiyasi (foiz yoki qatʼiy summa) admin tomonidan belgilanadi va **yoʻlovchiga
  oldindan koʻrsatiladi:** yakuniy narx, komissiya va toʻlov shartlari band qilishdan oldin
  ekranda boʻladi.
* Bekor qilish shartlari (qachongacha bepul, keyin qancha ushlanadi) ham oldindan koʻrsatiladi.

## 8. Telegram orqali kirish va xabarnomalar

**Kirish** (Telegramʼning saytga kirish vidjeti telefon raqamini bermaydi, shuning uchun bot
ishlatiladi):

1. Saytda "Telegram orqali kirish" bosiladi → server bir martalik kod yaratadi (5 daqiqa amal
   qiladi) va `t.me/<bot>?start=<kod>` havolasini beradi.
2. Bot "Telefon raqamini yuborish" tugmasini koʻrsatadi. Bot raqamni faqat foydalanuvchining
   **oʻz kontakti** boʻlsa qabul qiladi (kontaktdagi `user_id` yozuvchiga teng).
3. Server kodni Telegram ID va telefon raqamiga bogʻlaydi; sayt kodni tekshirib turadi va
   tasdiqlangach mavjud sessiya tizimi orqali kirish beriladi.

Botni siz Telegramʼda @BotFather orqali yaratasiz; bot tokeni faqat server sozlamalarida
saqlanadi.

**Xabarnomalar** ham shu bot orqali: haydovchiga yangi soʻrov va band qilish, yoʻlovchiga
taklif, tasdiq, eslatma va safar holati. Sayt ochiq boʻlsa holat har 10–15 soniyada yangilanadi
(Vercel doimiy ulanishlarni qoʻllamaydi).

## 9. Toʻlov moduli

* Har bir toʻlov tizimi alohida adapter: `click`, `uzum`, `wallet` (Google Pay va Apple Pay
  ekvayer orqali). Biror tizim tayyor boʻlmasa, u oʻchirilgan holda turadi.
* Toʻlov tizimining server xabarlari (callback) imzo bilan tekshiriladi; bir xabar ikki marta
  kelsa ham toʻlov bir marta hisoblanadi.
* Summalar butun soʻmda saqlanadi, kasr yoʻq.
* Pul qaytarish (bekor qilishda) admin panelidan, sababi bilan.
* Shartnoma va test kalitlari boʻlmaguncha bu modul faqat avtomatik testlarda ishlaydi;
  haqiqiy toʻlov yoqilmaydi.

## 10. Maʼlumotlar bazasi (yangi jadvallar)

Mavjud `users` jadvali kengaytiriladi: `email` va `password_hash` ixtiyoriy boʻladi, yangi
ustunlar `phone` (noyob), `telegram_id` (noyob), `phone_verified_at`, `roles`.

| Jadval | Asosiy ustunlar |
|---|---|
| `telegram_logins` | kod xeshi, telegram_id, telefon, holat, amal qilish muddati |
| `driver_profiles` | user_id, F.I.Sh., holat (qoralama/tekshiruvda/tasdiqlangan/rad etilgan/toʻxtatilgan), tasdiqlagan admin, sana, rad etish sababi |
| `vehicles` | driver_id, rusum, rang, davlat raqami (noyob), oʻrinlar soni |
| `driver_documents` | driver_id, turi, fayl kaliti, amal qilish muddati, holat |
| `pickup_points` | location_id (tuman), nomi, izoh, faol |
| `fare_rules` | qayerdan (tuman yoki viloyat), qayerga, bir joy uchun min/max, butun mashina uchun min/max, komissiya |
| `trips` | driver_id, vehicle_id, qayerdan, qayerga, olib ketish joyi, joʻnash vaqti, joylar soni, boʻsh joylar, bir joy narxi, holat |
| `ride_requests` | passenger_id, qayerdan, qayerga, vaqt oraligʻi, joylar soni yoki butun mashina, xohlagan narx, holat, muddati |
| `offers` | request_id, driver_id, narx, joʻnash vaqti, holat, muddati |
| `bookings` | passenger_id, trip_id, joylar soni, narx, komissiya, holat, manba (eʼlon yoki soʻrov) |
| `payments` | booking_id, tizim (click/uzum/wallet), summa, holat, tashqi ID, qaytarilgan summa |
| `payment_events` | payment_id, tizim xabari, imzo tekshiruvi natijasi, vaqt |
| `ratings` | booking_id, kim kimga, baho (1–5), izoh |
| `complaints` | booking_id, kim, turi, matni, holat, javob bergan admin |
| `status_log` | obyekt turi va ID, eski va yangi holat, kim, sabab, vaqt |

Joylar soni bir vaqtda ikki kishiga sotilmasligi uchun band qilish tranzaksiya ichida tekshiriladi.

## 11. API (`/api/v1/taxi/...`)

| Guruh | Endpointlar |
|---|---|
| Kirish | `POST /auth/telegram/start`, `GET /auth/telegram/status/{kod}`, `POST /telegram/webhook` (faqat Telegram, maxfiy kalit bilan) |
| Joylar | `GET /places` (ruxsat etilgan qayerdan/qayerga), `GET /pickup-points?location=` |
| Safarlar | `GET /trips?from=&to=&date=`, `POST /trips`, `PATCH /trips/{id}` (holat), `GET /trips/mine` |
| Soʻrovlar | `POST /requests`, `GET /requests/open` (haydovchi uchun, oʻz yoʻnalishlari), `DELETE /requests/{id}` |
| Takliflar | `POST /requests/{id}/offers`, `POST /offers/{id}/accept`, `DELETE /offers/{id}` |
| Band qilish | `POST /trips/{id}/bookings`, `POST /bookings/{id}/confirm` / `reject` / `cancel`, `GET /bookings/mine` |
| Toʻlov | `POST /bookings/{id}/payments`, `POST /payments/{tizim}/callback` |
| Haydovchi | `GET/PUT /driver/profile`, `POST /driver/documents`, `GET /driver/earnings` |
| Baho va shikoyat | `POST /bookings/{id}/rating`, `POST /bookings/{id}/complaints` |
| Admin | `GET /admin/drivers?status=`, `POST /admin/drivers/{id}/approve` / `reject` / `suspend`, `GET /admin/bookings`, `GET/PUT /admin/fare-rules`, `GET/PATCH /admin/complaints`, `POST /admin/payments/{id}/refund`, `GET /admin/stats` |

Hammasi mavjud sessiya, CSRF va soʻrovlar chegarasi (rate limit) tizimidan foydalanadi.

## 12. Sahifalar

* **Yoʻlovchi:** taksi bosh sahifasi (qayerdan-qayerga, sana), safarlar roʻyxati, safar sahifasi
  va band qilish, soʻrov yuborish, kelgan takliflar, toʻlov, "Mening safarlarim", baho va shikoyat.
* **Haydovchi:** roʻyxatdan oʻtish va hujjatlar, safar eʼlon qilish, ochiq soʻrovlar va taklif
  yuborish, band qilishlarni tasdiqlash, safar holati, daromad va tarix.
* **Admin:** haydovchilar navbati (hujjatlar bilan), buyurtmalar, tariflar, shikoyatlar,
  toʻlovlar va qaytarishlar, statistika.
* Barcha matnlar oʻzbek (2027 alifbosi sozlamasi bilan), rus va ingliz tillarida. Avval telefon
  uchun qilinadi.

## 13. Xavfsizlik va ishonch

* Haydovchi va yoʻlovchi telefon raqami bir-biriga **faqat band qilish tasdiqlangandan keyin**
  koʻrsatiladi va safar tugagach yana yashiriladi.
* Admin sahifalari faqat admin rolidagi akkauntlar uchun; har bir admin harakati jurnalga yoziladi.
* Hujjat fayllari maxfiy saqlanadi, vaqtinchalik havola orqali faqat adminga ochiladi.
* Soʻrov, taklif va band qilishga chegaralar (spam va soxta buyurtmalarga qarshi).
* Shikoyat tushgan haydovchini admin bir tugma bilan toʻxtata oladi.
* Saytda hech qanday namunaviy (soxta) safar yoki haydovchi koʻrsatilmaydi: koʻrsatiladigan har
  bir safar haqiqiy haydovchi tomonidan eʼlon qilingan boʻladi.

## 14. Ishlab chiqish bosqichlari

| Bosqich | Ishlar | Tayyor deb hisoblanadi, qachonki |
|---|---|---|
| 1. Tahlil | Shu hujjat; 1-boʻlimdagi masalalar boʻyicha yurist va bank bilan uchrashuv | Hujjat tasdiqlangan, ochiq savollarga javob bor |
| 2. Backend | Jadvallar va migratsiya, Telegram kirish, haydovchi profili, safar, soʻrov, taklif, band qilish, holatlar, toʻlov moduli (test rejimi), xabarnomalar | Barcha endpointlar avtomatik testlar bilan ishlaydi; bir joyni ikki kishi band qila olmasligi testlangan |
| 3. Frontend | Yoʻlovchi va haydovchi sahifalari | Ikkala rejim telefon brauzerida boshidan oxirigacha bosib oʻtiladi (brauzer testlari) |
| 4. Admin | Tasdiqlash, nazorat, tariflar, shikoyatlar, statistika | Admin haydovchini tasdiqlashdan pul qaytarishgacha hammasini panelda qiladi |
| 5. Sinov | Avval jamoa ichida, keyin 5–10 haydovchi va tanish yoʻlovchilar bilan Sariosiyo → Termiz | 1-boʻlim hal qilingan; haqiqiy safarlar oʻtgan; natijalar yozilgan |

## 15. Pilot oʻlchovlari

Eʼlon qilingan safarlar va soʻrovlar soni, band qilish ulushi, soʻrovga birinchi taklifgacha
oʻtgan vaqt, bekor qilishlar va kelmaganlar, toʻlov muvaffaqiyati, oʻrtacha baho, shikoyatlar
soni va hal qilinish vaqti, faol haydovchilar soni.

## 16. Ochiq savollar

1. Qaytish safarlari (boshqa viloyatdan Surxondaryoga) ruxsat etiladimi? (3-boʻlimdagi taxmin)
2. Pul oqimi: A yoki B (1-boʻlim, 4-band)? Shartnomalar tayyor boʻlguncha naqd toʻlov boʻladimi?
3. T-Port komissiyasi qancha va kim toʻlaydi: yoʻlovchimi, haydovchimi?
4. Bekor qilish shartlari: qachongacha bepul?
5. Haydovchi band qilishni qoʻlda tasdiqlaydimi yoki avtomatik tasdiqlanadimi?
6. Pilotda qaysi pyataklar (olib ketish joylari) birinchi boʻlib qoʻshiladi?

## 17. Telegram botni ulash

Bot: **@uz_tg_name_bot**. BotFather'dagi `/setdomain` shart emas: T-Port Telegram'ning sayt
tugmasini emas, bot ichida "telefon raqamini yuborish" tugmasini ishlatadi.

Bot tokenini hech kimga (shu jumladan chatga) yubormang; uni faqat sozlamalarga oʻzingiz yozasiz.

**Lokal (kompyuterda):** loyiha ildizidagi `.env` fayliga (gitga tushmaydi):

```
YOLCI_TELEGRAM_BOT_TOKEN=<BotFather bergan token>
YOLCI_TELEGRAM_BOT_USERNAME=uz_tg_name_bot
YOLCI_TAXI_ADMIN_PHONES=["+998XXXXXXXXX"]
```

`node scripts/dev.mjs` token borligini koʻrib, botni avtomatik ishga tushiradi (long polling:
Telegram `localhost`ga ulana olmaydi). Botda webhook oʻrnatilgan boʻlsa, avval
`python -m app.taxi.poll --delete-webhook`.

**Vercel (production):** Settings → Environment Variables'ga yuqoridagi uchtasi va
`YOLCI_TELEGRAM_WEBHOOK_SECRET` (32+ tasodifiy belgi). Deploydan keyin bir marta:

```
python -m app.taxi.poll --set-webhook https://t-port-uz.vercel.app/api/v1/taxi/telegram/webhook
```

## 18. Holat (2026-12-14)

* **2-bosqich (backend) tayyor:** jadvallar va migratsiya (`0009`), Telegram orqali kirish,
  haydovchi profili va hujjatlar, safar eʼlon qilish va band qilish, soʻrov va takliflar,
  muddatlar, toʻlov moduli (faqat test rejimi), baho, shikoyat, admin API. Testlar:
  `backend/tests/test_taxi.py`.
* Toʻlov: Click, Uzum Pay va Google/Apple Pay adapterlari merchant shartnomasi va API
  hujjatlari kelgach yoziladi. Ungacha online toʻlov yoqilmagan: yoʻlovchi haydovchiga naqd toʻlaydi.
* 16-boʻlimdagi ochiq savollar uchun vaqtincha qabul qilingan qarorlar: qaytish safarlari ruxsat
  (bir uchi Surxondaryoda boʻlsa yetarli); komissiya 0% (admin tarif bilan oʻzgartiradi);
  haydovchi band qilishni 10 daqiqada qoʻlda tasdiqlaydi.
* **3-bosqich (sahifalar) tayyor:** `/taxi` (safar qidirish, band qilish, soʻrov yuborish),
  `/taxi/my` (band qilganlarim, soʻrovlar va takliflar, toʻlov, baho, shikoyat), `/taxi/driver`
  (profil, hujjatlar, safar eʼlon qilish, yoʻlovchilar soʻrovlariga taklif, band qilishlarni
  tasdiqlash), `/taxi/login` (Telegram orqali kirish), `/taxi/pay/test/<id>` (faqat test toʻlov).
  Uch tilda, telefon uchun. Sahifalar har 15 soniyada yangilanadi; tezkor xabar Telegram orqali.
* **4-bosqich (admin paneli) tayyor:** `/taxi/admin` — haydovchilar navbati (hujjat rasmlari,
  tasdiqlash, rad etish, toʻxtatish), buyurtmalar, toʻlovlar va pulni qaytarish, tariflar,
  olib ketish joylari, shikoyatlar, statistika. Faqat `YOLCI_TAXI_ADMIN_PHONES` dagi raqamlar
  bilan kirganlarga ochiladi.
* Keyingi: 5-bosqich — 1-boʻlimdagi masalalar hal boʻlgach, haqiqiy haydovchi va yoʻlovchilar
  bilan sinov.
