import { COFFEE_DEFAULT_WHATSAPP } from "@/lib/coffee/coffee-fallbacks";
import type { CoffeeLanguage } from "@/types/coffee";

type BuildCoffeeWhatsAppUrlInput = {
  phone?: string | null;
  outletName: string;
  lang: CoffeeLanguage;
};

export function normalizeWhatsAppPhone(phone?: string | null) {
  const digits = String(phone ?? "").replace(/\D/g, "");

  if (!digits) return COFFEE_DEFAULT_WHATSAPP;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;

  return digits;
}

export function buildCoffeeWhatsAppUrl({ phone, outletName, lang }: BuildCoffeeWhatsAppUrlInput) {
  const safePhone = normalizeWhatsAppPhone(phone);
  const message =
    lang === "en"
      ? `Hi ${outletName}, I would like to ask about the menu and opening hours.`
      : `Halo ${outletName}, saya mau tanya menu dan jam buka.`;

  return `https://wa.me/${safePhone}?text=${encodeURIComponent(message)}`;
}
