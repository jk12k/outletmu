import { Prisma, ProductAvailability, ProductOptionType } from "@prisma/client";
import { enumValue, slugifyFilePart, stringValue } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { normalizeBadgeText } from "@/lib/product-display";

export function normalizeInt(value: unknown, fallback: number) {
  const number = Math.floor(Number(value));
  return Number.isFinite(number) ? Math.max(0, number) : fallback;
}

export function normalizeBadges(body: Record<string, unknown>) {
  const rawBadges = Array.isArray(body.badges) ? body.badges : [];
  const badges = rawBadges
    .map((badge) => stringValue(badge))
    .map((badge) => badge.trim().replaceAll(/\s+/g, " "))
    .filter((badge) => badge.length > 0 && badge.length <= 40);

  if (body.bestSeller === true) badges.push("Best Seller");
  if (body.newBadge === true) badges.push("New");

  const seen = new Set<string>();
  return badges.filter((badge) => {
    const key = normalizeBadgeText(badge);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function normalizeOptionPresets(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((option) => stringValue(option).toLowerCase())
    .filter((option) => ["temperature", "milk", "sugar", "ice", "addons"].includes(option));
}

export function normalizeSku(value: string) {
  const normalized = slugifyFilePart(value).replaceAll("-", "_").toUpperCase();
  return normalized || `SKU_${Date.now()}`;
}

export function normalizeAvailability(value: unknown, fallback: ProductAvailability) {
  return enumValue(value, ["AVAILABLE", "SOLD_OUT", "HIDDEN"] as const, fallback);
}

export function normalizeCompareAtPrice(value: unknown, price: number) {
  if (value === null) return null;
  const normalized = normalizeInt(value, 0);
  return normalized > price ? normalized : null;
}

export function isInvalidCompareAtPrice(value: unknown, price: number) {
  if (value === null || typeof value === "undefined" || value === "") return false;
  const normalized = normalizeInt(value, 0);
  return normalized > 0 && normalized <= price;
}

type NormalizedProductOptionValue = {
  id?: string;
  name: string;
  priceDelta: number;
  available: boolean;
  sortOrder: number;
};

type NormalizedProductOption = {
  id?: string;
  name: string;
  required: boolean;
  type: ProductOptionType;
  sortOrder: number;
  values: NormalizedProductOptionValue[];
};

type ProductOptionWriter = Pick<Prisma.TransactionClient, "productOption" | "productOptionValue">;

export function normalizeProductOptions(value: unknown): NormalizedProductOption[] {
  if (!Array.isArray(value)) return [];

  return value
    .slice(0, 12)
    .map((rawOption, index) => {
      if (!rawOption || typeof rawOption !== "object") return null;
      const option = rawOption as Record<string, unknown>;
      const name = stringValue(option.name).trim().replaceAll(/\s+/g, " ");
      if (!name) return null;

      const rawValues = Array.isArray(option.values) && option.values.length
        ? option.values
        : Array.isArray(option.options) && option.options.length
          ? option.options
          : Array.isArray(option.choices) && option.choices.length
            ? option.choices
            : [];
      const values = rawValues
        .slice(0, 24)
        .map((rawValue, valueIndex) => {
          if (!rawValue || typeof rawValue !== "object") return null;
          const optionValue = rawValue as Record<string, unknown>;
          const valueName = stringValue(optionValue.name).trim().replaceAll(/\s+/g, " ");
          if (!valueName) return null;

          return {
            id: normalizeOptionalId(optionValue.id),
            name: valueName.slice(0, 80),
            priceDelta: normalizeInt(optionValue.priceDelta ?? optionValue.additionalPrice, 0),
            available: (optionValue.available ?? optionValue.isActive) !== false,
            sortOrder: normalizeInt(optionValue.sortOrder, valueIndex)
          };
        })
        .filter(Boolean) as NormalizedProductOptionValue[];

      if (!values.length) return null;

      return {
        id: normalizeOptionalId(option.id),
        name: name.slice(0, 80),
        required: option.required === true,
        type: normalizeOptionType(option.type ?? option.selectionType),
        sortOrder: normalizeInt(option.sortOrder, index),
        values
      };
    })
    .filter(Boolean) as NormalizedProductOption[];
}

export async function syncProductOptions(productId: string, optionInputs: NormalizedProductOption[]) {
  await prisma.$transaction(async (tx) => {
    await replaceProductOptions(tx, productId, optionInputs);
  });
}

export async function replaceProductOptions(
  tx: ProductOptionWriter,
  productId: string,
  optionInputs: NormalizedProductOption[]
) {
  const existingOptions = await tx.productOption.findMany({
    where: { productId },
    select: { id: true }
  });
  const existingOptionIds = existingOptions.map((option) => option.id);

  if (existingOptionIds.length) {
    await tx.productOptionValue.deleteMany({
      where: { optionId: { in: existingOptionIds } }
    });
  }

  await tx.productOption.deleteMany({
    where: { productId }
  });

  for (const optionInput of optionInputs) {
    await tx.productOption.create({
      data: {
        productId,
        name: optionInput.name,
        required: optionInput.required,
        type: optionInput.type,
        sortOrder: optionInput.sortOrder,
        values: {
          create: optionInput.values.map((value) => ({
            name: value.name,
            priceDelta: value.priceDelta,
            available: value.available,
            sortOrder: value.sortOrder
          }))
        }
      }
    });
  }
}

export async function syncOptionPresets(productId: string, optionPresets: string[]) {
  await syncProductOptions(
    productId,
    optionPresets
      .map((preset, index) => {
        const option = optionPresetMap[preset];
        if (!option) return null;
        return {
          name: option.name,
          required: option.required,
          type: option.type,
          sortOrder: index,
          values: option.values.map(([name, priceDelta], valueIndex) => ({
            name,
            priceDelta,
            available: true,
            sortOrder: valueIndex
          }))
        };
      })
      .filter(Boolean) as NormalizedProductOption[]
  );
}

export const replaceOptions = syncOptionPresets;

function normalizeOptionalId(value: unknown) {
  const id = stringValue(value).trim();
  return id.length > 0 && id.length <= 128 ? id : undefined;
}

function normalizeOptionType(value: unknown) {
  return stringValue(value).toLowerCase() === "multiple" ? ProductOptionType.MULTIPLE : ProductOptionType.SINGLE;
}

export async function findProductForResponse(id: string, outletId: string) {
  return prisma.product.findFirst({
    where: { id, outletId },
    include: {
      options: {
        orderBy: { sortOrder: "asc" },
        include: { values: { orderBy: { sortOrder: "asc" } } }
      }
    }
  });
}

const optionPresetMap: Record<
  string,
  {
    name: string;
    required: boolean;
    type: ProductOptionType;
    values: Array<[string, number]>;
  }
> = {
  temperature: {
    name: "Temperature",
    required: true,
    type: ProductOptionType.SINGLE,
    values: [["Hot", 0], ["Iced", 0]]
  },
  milk: {
    name: "Milk",
    required: false,
    type: ProductOptionType.SINGLE,
    values: [["Fresh Milk", 0], ["Oat Milk", 6000], ["Extra Milk", 4000], ["No Milk", 0]]
  },
  sugar: {
    name: "Sugar",
    required: false,
    type: ProductOptionType.SINGLE,
    values: [["Normal", 0], ["Less Sugar", 0], ["No Sugar", 0], ["Extra Sweet", 0]]
  },
  ice: {
    name: "Ice",
    required: false,
    type: ProductOptionType.SINGLE,
    values: [["Normal Ice", 0], ["Less Ice", 0], ["No Ice", 0]]
  },
  addons: {
    name: "Add-ons",
    required: false,
    type: ProductOptionType.MULTIPLE,
    values: [["Extra Shot", 5000], ["Caramel", 5000], ["Cream", 4000]]
  }
};
