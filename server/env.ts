// Muhit o'zgaruvchilarini eng birinchi bo'lib yuklaydi.
// index.ts da ENG BIRINCHI import shu bo'lishi kerak — shunda boshqa modullar
// (masalan gemini.ts) yuklanishidan oldin process.env to'ldiriladi.
import { config } from "dotenv";

config({ path: ".env.local" });
config(); // .env ham (agar bo'lsa)
