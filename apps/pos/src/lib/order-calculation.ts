import type { Prisma, Product, ProductOption, ProductOptionValue } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type ProductForOrder = Product & {
  options: Array<ProductOption & { values: ProductOptionValue[] }>;
};

type OrderCalculationDb = Pick<Prisma.TransactionClient, "product">;

export type IncomingModifier = {
  optionId?: string;
  valueId?: string;
  optionName?: string;
  valueName?: string;
};

export type IncomingOrderItem = {
  productId?: string;
  quantity?: number;
  note?: string;
  modifiers?: IncomingModifier[];
};

export type CalculatedOrderItem = {
  productId: string;
  productName: string;
  categoryId: string;
  image?: string;
  basePrice: number;
  quantity: number;
  note?: string;
  totalPrice: number;
  unitCost: number;
  totalCost: number;
  modifiers: Array<{
    optionId: string;
    valueId: string;
    optionName: string;
    valueName: string;
    priceDelta: number;
  }>;
};

type ResolvedModifier = CalculatedOrderItem["modifiers"][number];

export const invalidCartItemCode = "INVALID_CART_ITEM";
export const staleCartMessage = "Beberapa item di keranjang sudah tidak valid.";

export class OrderCalculationError extends Error {
  code?: string;
  invalidProductIds: string[];

  constructor(message: string, options: { code?: string; invalidProductIds?: string[] } = {}) {
    super(message);
    this.name = "OrderCalculationError";
    this.code = options.code;
    this.invalidProductIds = [...new Set(options.invalidProductIds ?? [])].filter(Boolean);
  }
}

export function jsonOrderCalculationError(error: OrderCalculationError, status = 400) {
  return Response.json(
    {
      ok: false,
      message: error.message,
      error: error.message,
      ...(error.code ? { code: error.code } : {}),
      ...(error.code === invalidCartItemCode ? { invalidProductIds: error.invalidProductIds } : {})
    },
    { status }
  );
}

export async function calculateOrderItems(outletId: string, incomingItems: IncomingOrderItem[], db: OrderCalculationDb = prisma) {
  if (!Array.isArray(incomingItems) || !incomingItems.length) {
    throw new OrderCalculationError("Items wajib diisi.");
  }

  const productIds = [...new Set(incomingItems.map((item) => item.productId).filter(Boolean))] as string[];
  const products = await db.product.findMany({
    where: {
      id: { in: productIds },
      outletId,
      isActive: true,
      availability: { not: "HIDDEN" }
    },
    include: {
      options: {
        orderBy: { sortOrder: "asc" },
        include: { values: { orderBy: { sortOrder: "asc" } } }
      }
    }
  });

  const productById = new Map(products.map((product) => [product.id, product]));
  const invalidProductIds = productIds.filter((productId) => !productById.has(productId));

  if (invalidProductIds.length) {
    throw invalidCartItemError(invalidProductIds);
  }

  const calculatedItems = incomingItems.map((item) => {
    if (!item.productId) {
      throw new OrderCalculationError("productId wajib diisi.");
    }

    const product = productById.get(item.productId);
    if (!product) {
      throw invalidCartItemError([item.productId]);
    }

    if (product.availability === "SOLD_OUT") {
      throw invalidCartItemError([product.id]);
    }

    const quantity = Math.max(1, Math.floor(Number(item.quantity ?? 1)));
    const modifiers = validateAndResolveModifiers(product, item.modifiers ?? []);
    const unitPrice = product.price + modifiers.reduce((sum, modifier) => sum + modifier.priceDelta, 0);
    const unitCost = Math.max(0, product.cost ?? 0);

    return {
      productId: product.id,
      productName: product.name,
      categoryId: product.categoryId,
      image: product.image ?? undefined,
      basePrice: product.price,
      quantity,
      note: item.note?.trim() || undefined,
      totalPrice: unitPrice,
      unitCost,
      totalCost: unitCost * quantity,
      modifiers
    };
  });

  return calculatedItems;
}

export function calculateTotals({
  items,
  taxRate,
  serviceRate
}: {
  items: CalculatedOrderItem[];
  taxRate: number;
  serviceRate: number;
}) {
  const subtotal = items.reduce((sum, item) => sum + item.totalPrice * item.quantity, 0);
  const serviceCharge = Math.round(subtotal * (serviceRate / 100));
  const tax = Math.round(subtotal * (taxRate / 100));

  return {
    subtotal,
    serviceCharge,
    tax,
    total: subtotal + serviceCharge + tax
  };
}

export function buildOrderItemCreateInput(items: CalculatedOrderItem[]): Prisma.OrderItemCreateWithoutOrderInput[] {
  return items.map((item) => ({
    product: { connect: { id: item.productId } },
    productName: item.productName,
    categoryId: item.categoryId,
    image: item.image,
    basePrice: item.basePrice,
    quantity: item.quantity,
    note: item.note,
    totalPrice: item.totalPrice,
    unitCost: item.unitCost,
    totalCost: item.totalCost,
    modifiers: {
      create: item.modifiers.map((modifier) => ({
        option: { connect: { id: modifier.optionId } },
        value: { connect: { id: modifier.valueId } },
        optionName: modifier.optionName,
        valueName: modifier.valueName,
        priceDelta: modifier.priceDelta
      }))
    }
  }));
}

function validateAndResolveModifiers(product: ProductForOrder, incomingModifiers: IncomingModifier[]) {
  const selectedByOption = new Map<string, string[]>();
  const resolvedSelections = incomingModifiers.map((modifier) => resolveIncomingModifier(product, modifier));

  resolvedSelections.forEach((modifier) => {
    const current = selectedByOption.get(modifier.optionId) ?? [];
    selectedByOption.set(modifier.optionId, [...current, modifier.valueId]);
  });

  const resolved: ResolvedModifier[] = [];

  product.options.forEach((option) => {
    const visible = isOptionVisible(option, selectedByOption);
    if (!visible) {
      if (selectedByOption.has(option.id)) {
        throw invalidCartItemError([product.id]);
      }
      return;
    }

    const selectedValueIds = selectedByOption.get(option.id) ?? [];

    if (option.required && !selectedValueIds.length) {
      throw invalidCartItemError([product.id]);
    }

    if (option.type === "SINGLE" && selectedValueIds.length > 1) {
      throw invalidCartItemError([product.id]);
    }

    selectedValueIds.forEach((valueId) => {
      const value = option.values.find((candidate) => candidate.id === valueId);
      if (!value || !value.available) {
        throw invalidCartItemError([product.id]);
      }

      resolved.push({
        optionId: option.id,
        valueId: value.id,
        optionName: option.name,
        valueName: value.name,
        priceDelta: value.priceDelta
      });
    });
  });

  return resolved;
}

function resolveIncomingModifier(product: ProductForOrder, modifier: IncomingModifier) {
  const option = findCurrentOption(product, modifier);
  if (!option) {
    throw invalidCartItemError([product.id]);
  }

  const value = findCurrentValue(option, modifier);
  if (!value || !value.available) {
    throw invalidCartItemError([product.id]);
  }

  return {
    optionId: option.id,
    valueId: value.id
  };
}

function findCurrentOption(product: ProductForOrder, modifier: IncomingModifier) {
  if (modifier.optionId) {
    const byId = product.options.find((option) => option.id === modifier.optionId);
    if (byId) return byId;
  }

  if (!modifier.optionName) return null;
  const incomingName = normalizeOptionName(modifier.optionName);
  return (
    product.options.find((option) => optionNameMatches(incomingName, option.name)) ??
    null
  );
}

function findCurrentValue(option: ProductOption & { values: ProductOptionValue[] }, modifier: IncomingModifier) {
  if (modifier.valueId) {
    const byId = option.values.find((value) => value.id === modifier.valueId);
    if (byId) return byId;
  }

  if (!modifier.valueName) return null;
  const incomingName = normalizeOptionName(modifier.valueName);
  return option.values.find((value) => normalizeOptionName(value.name) === incomingName) ?? null;
}

function isOptionVisible(option: ProductOption, selectedByOption: Map<string, string[]>) {
  if (!option.appliesWhenOptionId || !option.appliesWhenValueId) {
    return true;
  }

  return selectedByOption.get(option.appliesWhenOptionId)?.includes(option.appliesWhenValueId) ?? false;
}

function optionNameMatches(incomingName: string, currentName: string) {
  if (incomingName === normalizeOptionName(currentName)) return true;
  return optionNameAliases.some((aliases) => {
    const normalizedAliases = aliases.map(normalizeOptionName);
    return normalizedAliases.includes(incomingName) && normalizedAliases.includes(normalizeOptionName(currentName));
  });
}

function normalizeOptionName(value: string) {
  return value.trim().toLowerCase().replaceAll(/[^a-z0-9]+/g, " ");
}

function invalidCartItemError(invalidProductIds: string[]) {
  return new OrderCalculationError(staleCartMessage, {
    code: invalidCartItemCode,
    invalidProductIds
  });
}

const optionNameAliases = [
  ["Milk", "Milk option"],
  ["Sugar", "Sugar level"],
  ["Ice", "Ice level"]
];
