// Promptni (o'zbekcha tabiiy til) o'yin buyrug'iga aylantirish.
//
// Ishlash tartibi (muhim):
//   1) AVVAL belgilangan KALIT SO'ZLAR tekshiriladi. Buyruq tanish so'z bilan
//      yozilgan bo'lsa — AI'ga umuman yuborilmaydi, to'g'ridan-to'g'ri qoida bilan
//      bajariladi (tez va bepul).
//   2) Tanish kalit so'z topilmasa — o'shanda Gemini AI o'qib tushunib action qaytaradi.
//   3) AI kaliti yo'q yoki xato bo'lsa — standart 'top tomon yugur' buyrug'i.

import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
import type { ClientAction, ActionType, Direction } from "../shared/types";

export interface PromptContext {
  number: number;
  teamName: string;
  teammateNumbers: number[];
}

export type ParseSource = "keyword" | "ai" | "default";

export interface ParseResult {
  action: ClientAction;
  source: ParseSource;
}

const API_KEY = process.env.GEMINI_API_KEY?.trim();

let model: ReturnType<GoogleGenerativeAI["getGenerativeModel"]> | null = null;
if (API_KEY) {
  try {
    const genAI = new GoogleGenerativeAI(API_KEY);
    model = genAI.getGenerativeModel({
      model: "gemini-2.0-flash",
      systemInstruction:
        "Sen 2D futbol o'yini uchun buyruq tahlilchisisan. Foydalanuvchi (o'quvchi) " +
        "o'z futbolchisiga erkin so'zlar bilan buyruq yozadi. Sen uni QAT'IY JSON " +
        "action'ga aylantirasan. Faqat JSON qaytar.\n" +
        "type qiymatlari: 'move' (yurish), 'pass' (uzatish), 'shoot' (zarba/gol urish), 'stop' (to'xtash).\n" +
        "direction (faqat move uchun): 'up' (tepaga), 'down' (pastga), 'left' (chapga), " +
        "'right' (o'ngga), 'goal' (raqib darvozasi tomon), 'own_goal' (o'z darvozasi tomon), 'ball' (top tomon).\n" +
        "targetNumber (faqat pass uchun): qaysi raqamli jamoadoshga uzatilsin.\n" +
        "Agar mutlaqo tushunmasang {type:'move',direction:'ball'} qaytar.",
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: SchemaType.OBJECT,
          properties: {
            type: {
              type: SchemaType.STRING,
              enum: ["move", "pass", "shoot", "stop"],
              format: "enum",
            },
            direction: {
              type: SchemaType.STRING,
              enum: [
                "up",
                "down",
                "left",
                "right",
                "goal",
                "own_goal",
                "ball",
              ],
              format: "enum",
            },
            targetNumber: { type: SchemaType.NUMBER },
          },
          required: ["type"],
        },
      },
    });
    console.log("[gemini] Gemini API yoqildi (gemini-2.0-flash) — noaniq buyruqlar uchun.");
  } catch (err) {
    console.warn("[gemini] Gemini init xatosi:", err);
    model = null;
  }
} else {
  console.log("[gemini] GEMINI_API_KEY yo'q — faqat kalit-so'z parser ishlaydi.");
}

const VALID_TYPES: ActionType[] = ["move", "pass", "shoot", "stop"];
const VALID_DIRS: Direction[] = [
  "up",
  "down",
  "left",
  "right",
  "goal",
  "own_goal",
  "ball",
];

function sanitize(raw: unknown): ClientAction | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const type = o.type as ActionType;
  if (!VALID_TYPES.includes(type)) return null;
  const action: ClientAction = { type };
  if (type === "move") {
    const dir = o.direction as Direction;
    action.direction = VALID_DIRS.includes(dir) ? dir : "ball";
  }
  if (type === "pass") {
    const n = Number(o.targetNumber);
    if (Number.isFinite(n)) action.targetNumber = Math.round(n);
  }
  return action;
}

/**
 * Asosiy funksiya: avval kalit so'z, keyin (kerak bo'lsa) AI.
 */
export async function parsePrompt(
  text: string,
  ctx: PromptContext
): Promise<ParseResult> {
  // 1) Belgilangan kalit so'zlar
  const kw = keywordParse(text);
  if (kw) return { action: kw, source: "keyword" };

  // 2) Tanish so'z yo'q — AI o'qib tushunadi
  if (model) {
    try {
      const prompt =
        `Sening raqaming: ${ctx.number}. Jamoang: ${ctx.teamName}. ` +
        `Jamoadoshlaring raqamlari: ${ctx.teammateNumbers.join(", ")}.\n` +
        `Buyruq: "${text}"`;
      const result = await model.generateContent(prompt);
      const parsed = JSON.parse(result.response.text());
      const action = sanitize(parsed);
      if (action) return { action, source: "ai" };
    } catch (err) {
      console.warn("[gemini] parse xatosi:", (err as Error).message);
    }
  }

  // 3) Standart
  return { action: { type: "move", direction: "ball" }, source: "default" };
}

/**
 * Belgilangan kalit so'zlar bilan tahlil. Tanish buyruq topilmasa `null` qaytaradi
 * (o'shanda chaqiruvchi AI'ga murojaat qiladi).
 */
export function keywordParse(text: string): ClientAction | null {
  const t = text
    .toLowerCase()
    .replace(/['`’]/g, "") // o' -> o, o` -> o
    .trim();

  const numMatch = t.match(/(\d+)/);
  const num = numMatch ? parseInt(numMatch[1], 10) : undefined;

  // to'xtash
  if (/\b(toxta|tuxta|turgin|turib tur|stop)\b/.test(t)) {
    return { type: "stop" };
  }

  // uzatish (aniq kalit so'z + raqam)
  if (/(uzat|pas|pass|ber|oshir)/.test(t) && num !== undefined) {
    return { type: "pass", targetNumber: num };
  }

  // zarba / gol
  if (/(gol ur|zarba|shut|shoot|urib yubor)/.test(t) || /\bur\b/.test(t)) {
    return { type: "shoot" };
  }

  // yo'nalishlar (aniq so'zlar)
  if (/(darvoza|hujum)/.test(t)) return { type: "move", direction: "goal" };
  if (/(himoya|orqaga qayt)/.test(t))
    return { type: "move", direction: "own_goal" };
  if (/\b(ong|onga|ongga|right)\b/.test(t))
    return { type: "move", direction: "right" };
  if (/\b(chap|chapga|left)\b/.test(t))
    return { type: "move", direction: "left" };
  if (/\b(tepa|tepaga|yuqori|yuqoriga|up)\b/.test(t))
    return { type: "move", direction: "up" };
  if (/\b(past|pastga|quyi|quyiga|down)\b/.test(t))
    return { type: "move", direction: "down" };
  if (/\b(top|topga|ball)\b/.test(t))
    return { type: "move", direction: "ball" };

  // Tanish kalit so'z topilmadi — AI hal qilsin
  return null;
}
