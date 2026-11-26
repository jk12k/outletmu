export const DEFAULT_TIMEZONE = "Asia/Jakarta";

export const INDONESIA_TIMEZONES = [
  {
    code: "WIB",
    timezone: "Asia/Jakarta",
    title: "WIB — Asia/Jakarta",
    description: "Jawa, Sumatra, Jakarta, Banten, Kalimantan Barat/Tengah"
  },
  {
    code: "WITA",
    timezone: "Asia/Makassar",
    title: "WITA — Asia/Makassar",
    description: "Bali, Sulawesi, NTB, NTT, Kalimantan Timur/Selatan/Utara"
  },
  {
    code: "WIT",
    timezone: "Asia/Jayapura",
    title: "WIT — Asia/Jayapura",
    description: "Papua dan Maluku"
  }
] as const;

export type OutletTimezone = (typeof INDONESIA_TIMEZONES)[number]["timezone"];

export function isValidOutletTimezone(timezone: unknown): timezone is OutletTimezone {
  return typeof timezone === "string" && INDONESIA_TIMEZONES.some((item) => item.timezone === timezone);
}

export function getTimezoneCode(timezone: string) {
  return INDONESIA_TIMEZONES.find((item) => item.timezone === timezone)?.code ?? "WIB";
}

export function getTimezoneLabel(timezone: string) {
  return INDONESIA_TIMEZONES.find((item) => item.timezone === timezone)?.title ?? INDONESIA_TIMEZONES[0].title;
}
