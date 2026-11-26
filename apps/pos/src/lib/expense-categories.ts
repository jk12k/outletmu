export const expenseCategories = [
  "RAW_MATERIAL",
  "SALARY",
  "RENT",
  "UTILITIES",
  "MARKETING",
  "MAINTENANCE",
  "OTHER"
] as const;

export type ExpenseCategoryValue = (typeof expenseCategories)[number];

export const expenseCategoryLabels: Record<ExpenseCategoryValue, string> = {
  RAW_MATERIAL: "Bahan baku",
  SALARY: "Gaji",
  RENT: "Sewa",
  UTILITIES: "Utilitas",
  MARKETING: "Marketing",
  MAINTENANCE: "Maintenance",
  OTHER: "Lainnya"
};

export const expenseCategoryOptions = expenseCategories.map((value) => ({
  value,
  label: expenseCategoryLabels[value]
}));

export function getExpenseCategoryLabel(value: string) {
  return expenseCategoryLabels[value as ExpenseCategoryValue] ?? value;
}
