# ⚽ Football.ai

Prompt bilan o'ynaladigan futbol — o'quvchilar **kod** bilan qo'shiladi, avtomatik
**2 jamoaga** bo'linadi, har biri jamoadagi **raqamli futbolchisini** boshqaradi.
O'ng-pastdagi oynaga o'zbekcha buyruq yoziladi ("o'ngga yur", "7-raqamga uzat",
"gol ur") — buyruq **avval kalit so'zlar** bilan, tanish so'z bo'lmasa **Gemini AI**
bilan tahlil qilinadi va **2D yuqoridan ko'rinishdagi** maydonda futbolchi harakat qiladi.
Belgilangan vaqt ichida ko'p **gol** urgan jamoa g'olib.

## Texnologiyalar
- **Frontend:** Next.js 16 + React 19 + Tailwind 4 + TypeScript (Canvas render)
- **Server:** Node + Socket.io (authoritative, 30 FPS tick loop)
- **AI:** Google Gemini (`gemini-2.0-flash`) — faqat noaniq buyruqlar uchun

## O'rnatish
```bash
npm install
cp .env.local.example .env.local   # va GEMINI_API_KEY ni to'ldiring (ixtiyoriy)
```
`GEMINI_API_KEY` ni https://aistudio.google.com/apikey dan oling.
Kalit bo'lmasa ham o'yin ishlaydi — faqat kalit-so'z parser bilan.

## Ishga tushirish
```bash
npm run dev
```
Bu bir vaqtda ikkalasini ishga tushiradi:
- Web: http://localhost:3000
- O'yin serveri: http://localhost:3001

## Qanday o'ynaladi
1. **Ustoz** bosh sahifada **"O'yin yaratish"** → 4 harfli **kod** oladi (masalan `8WWT`).
   Bu ekranni proyektorga chiqaring.
2. **O'quvchilar** telefonda saytga kirib, **kod + ism** bilan **qo'shilishadi**.
   Har biri avtomatik Ko'k yoki Qizil jamoaga va raqamga tayinlanadi.
3. Ustoz davomiylikni tanlab **"O'yinni boshlash"** ni bosadi.
4. Har o'quvchi o'ng-pastdagi oynaga buyruq yozadi:
   - Yo'nalish: `o'ngga`, `chapga`, `tepaga`, `pastga`, `darvoza tomon`
   - Uzatish: `7-raqamga uzat`
   - Zarba: `gol ur` / `zarba`
   - To'xtash: `to'xta`
   - Yoki erkin jumla — AI tushunadi (kalit bo'lsa).
5. Vaqt tugagach ko'p gol urgan jamoa **g'olib**.

## Buyruq tahlili tartibi
1. **Kalit so'z** topilsa → to'g'ridan-to'g'ri bajariladi (tez, bepul, 🔤).
2. Tanish so'z bo'lmasa → **Gemini AI** o'qib tushunadi (🤖).
3. Kalit yo'q/xato bo'lsa → standart "top tomon yugur".

## Loyiha tuzilishi
```
shared/      # umumiy tiplar va konstantalar
server/      # Socket.io server, Room, engine (fizika), gemini (buyruq tahlili)
app/         # Next.js sahifalar: / (bosh), /host/[code] (ustoz), /play/[code] (o'quvchi)
components/  # Field (canvas), PromptBox, Scoreboard, Lobby
lib/         # socket.io-client
```
