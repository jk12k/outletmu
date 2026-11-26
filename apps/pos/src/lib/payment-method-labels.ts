export const memberBalancePaymentMethodKey = "member-balance";

export function normalizePaymentMethodKey(method?: string | null) {
  if (!method) return "";

  const normalized = method.trim().replaceAll("_", "-").toLowerCase();
  if (normalized === "member-balance" || normalized === "balance" || normalized === "saldo-member") {
    return memberBalancePaymentMethodKey;
  }

  if (normalized === "debit") return "card";
  return normalized;
}

export function getPaymentMethodLabel(method?: string | null) {
  switch (normalizePaymentMethodKey(method)) {
    case "cash":
      return "Cash";
    case "qris":
      return "QRIS";
    case "card":
      return "Card";
    case "transfer":
      return "Transfer";
    case memberBalancePaymentMethodKey:
      return "Saldo Member";
    default:
      return method ? method.trim().replaceAll("_", " ") : "-";
  }
}
