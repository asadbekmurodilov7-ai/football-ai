"use client";

import { useEffect, useState } from "react";

// Telefon (yoki teginish qurilmasi) ekanini aniqlaydi. Muhim: landshaft telefonda
// ekran kengligi 640px'dan katta bo'ladi (masalan iPhone Pro Max yon = 932px),
// shuning uchun faqat kenglikka tayanib bo'lmaydi. Aniqlash mezoni:
//   - teginish (coarse pointer) qurilma  YOKI
//   - tor ekran (kenglik ≤ 640)          YOKI
//   - past ekran (balandlik ≤ 520)  → landshaft telefon shu bilan ushlanadi.
// SSR'da false qaytadi (hidratsiya nomuvofiqligidan qochish uchun).
const MOBILE_QUERY =
  "(pointer: coarse), (max-width: 640px), (max-height: 520px)";

export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return mobile;
}

// Ekran tik (portret) turibdimi — landshaftga o'tishni taklif qilish uchun.
export function useIsPortrait(): boolean {
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(orientation: portrait)");
    const update = () => setPortrait(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return portrait;
}
