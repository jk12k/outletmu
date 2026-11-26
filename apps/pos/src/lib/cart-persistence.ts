import type { CartItem } from "@/types/outletmu";

export const POS_CART_VERSION = 2;
export const POS_CART_STORAGE_PREFIX = "poskasir-cart";

export type PosCartScope = {
  outletId: string;
  userId: string;
};

export type PersistedPosCart = {
  cartVersion: number;
  outletId: string;
  userId: string;
  items: CartItem[];
  savedAt: string;
};

export function getPosCartStorageKey(scope: PosCartScope) {
  return `${POS_CART_STORAGE_PREFIX}:${scope.outletId}:${scope.userId}`;
}

export function readPersistedPosCart(scope: PosCartScope) {
  if (typeof window === "undefined") {
    return { items: [] as CartItem[], reset: false };
  }

  const key = getPosCartStorageKey(scope);
  const raw = window.localStorage.getItem(key);
  if (!raw) {
    return { items: [] as CartItem[], reset: false };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<PersistedPosCart>;
    const items = Array.isArray(parsed.items) ? parsed.items : [];
    const matchesScope =
      parsed.cartVersion === POS_CART_VERSION &&
      parsed.outletId === scope.outletId &&
      parsed.userId === scope.userId;

    if (!matchesScope) {
      window.localStorage.removeItem(key);
      return { items: [] as CartItem[], reset: items.length > 0 };
    }

    return { items, reset: false };
  } catch {
    window.localStorage.removeItem(key);
    return { items: [] as CartItem[], reset: true };
  }
}

export function writePersistedPosCart(scope: PosCartScope, items: CartItem[]) {
  if (typeof window === "undefined") return;

  const key = getPosCartStorageKey(scope);
  if (!items.length) {
    window.localStorage.removeItem(key);
    return;
  }

  const payload: PersistedPosCart = {
    cartVersion: POS_CART_VERSION,
    outletId: scope.outletId,
    userId: scope.userId,
    items,
    savedAt: new Date().toISOString()
  };

  window.localStorage.setItem(key, JSON.stringify(payload));
}

export function clearPosCartStorage(scope?: PosCartScope) {
  if (typeof window === "undefined") return;

  if (scope) {
    window.localStorage.removeItem(getPosCartStorageKey(scope));
    return;
  }

  for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
    const key = window.localStorage.key(index);
    if (key?.startsWith(`${POS_CART_STORAGE_PREFIX}:`)) {
      window.localStorage.removeItem(key);
    }
  }
}
