import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(value);
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function makeOrderCode(prefix = "PK") {
  const random = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${new Date().getHours().toString().padStart(2, "0")}${new Date()
    .getMinutes()
    .toString()
    .padStart(2, "0")}-${random}`;
}
