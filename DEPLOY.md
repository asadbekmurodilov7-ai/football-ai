# 🚀 Deploy qilish (Vercel + Render)

Football.ai ikki qismdan iborat:
- **Frontend (Next.js)** → **Vercel**
- **O'yin serveri (Socket.io)** → **Render** (doimiy WebSocket kerak, Vercel buni yurita olmaydi)

Tartib muhim: **avval serverni Render'ga**, keyin uning manzilini Vercel'ga bering.

---

## 1-qadam — Serverni Render'ga qo'yish

1. https://render.com ga GitHub bilan kiring.
2. **New +** → **Blueprint** → shu GitHub reponi tanlang → **Apply**.
   (`render.yaml` avtomatik o'qiladi: `npm install` + `npm run start:server`.)
3. (ixtiyoriy) **Environment** bo'limida `GEMINI_API_KEY` ni kiriting.
4. Deploy tugagach manzilni oling, masalan:
   `https://football-ai-server.onrender.com`

> Bepul plan harakatsizlikdan keyin "uxlaydi" — birinchi ulanish ~30s sekin bo'lishi mumkin.

---

## 2-qadam — Frontendni Vercel'ga qo'yish

Server manzili (`https://football-ai-server-yd7j.onrender.com`) kodda **default** qilib
yozilgan, shuning uchun env var **shart emas** — bir bosishda deploy:

1. https://vercel.com ga GitHub bilan kiring → **Add New… → Project** → shu repo.
2. **Deploy** ni bosing.

> Server manzili o'zgarsa: `lib/socket.ts` dagi `DEFAULT_SERVER_URL` ni yangilang,
> yoki Vercel'da `NEXT_PUBLIC_SERVER_URL` env var qo'shing (u ustunlik qiladi) va qayta deploy qiling.

---

## 3-qadam — Tekshirish

- Vercel manzilini oching → **O'yin yaratish** → kod chiqadi.
- Boshqa oynada kod bilan qo'shiling → o'yin ishlashi kerak.
- Ishlamasa: brauzer konsolida socket ulanish xatosini tekshiring va
  `NEXT_PUBLIC_SERVER_URL` to'g'ri (https, oxirida `/` yo'q) ekaniga ishonch hosil qiling.
