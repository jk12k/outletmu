export function formatCoffeePrice(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(value);
}

export function safeText(value: string | null | undefined, fallback: string) {
  const text = value?.trim();
  return text ? text : fallback;
}

export function createCoffeePublicId(value: string, index: number) {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized ? `${normalized}-${index + 1}` : `coffee-item-${index + 1}`;
}

export function formatCoffeeOpeningHours(value: string | null | undefined, fallback: string) {
  const hours = safeText(value, fallback);
  if (hours === fallback) return fallback;

  return hours.includes("Setiap hari") ? hours : `Setiap hari, ${hours.replace(/\s+-\s+/g, "–")}`;
}
