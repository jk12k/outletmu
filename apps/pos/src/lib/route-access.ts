export type AccessRole = "ADMIN" | "OWNER" | "MANAGER" | "CASHIER" | "KITCHEN" | "STAFF";

export type ProtectedRoute = {
  prefix: string;
  roles: AccessRole[];
};

export const roleHome: Record<AccessRole, string> = {
  ADMIN: "/dashboard",
  OWNER: "/dashboard",
  MANAGER: "/dashboard",
  CASHIER: "/kasir",
  KITCHEN: "/kitchen",
  STAFF: "/forbidden"
};

export const protectedPageRoutes: ProtectedRoute[] = [
  { prefix: "/dashboard", roles: ["OWNER", "MANAGER"] },
  { prefix: "/kasir", roles: ["OWNER", "MANAGER", "CASHIER"] },
  { prefix: "/pos", roles: ["OWNER", "MANAGER", "CASHIER"] },
  { prefix: "/orders", roles: ["OWNER", "MANAGER", "CASHIER"] },
  { prefix: "/kitchen", roles: ["OWNER", "MANAGER", "KITCHEN"] },
  { prefix: "/members", roles: ["OWNER", "MANAGER", "CASHIER"] },
  { prefix: "/products", roles: ["OWNER", "MANAGER"] },
  { prefix: "/inventory", roles: ["OWNER", "MANAGER"] },
  { prefix: "/tables", roles: ["OWNER", "MANAGER"] },
  { prefix: "/staff", roles: ["OWNER", "MANAGER"] },
  { prefix: "/settings", roles: ["OWNER", "MANAGER"] },
  { prefix: "/reports", roles: ["OWNER", "MANAGER"] },
  { prefix: "/expenses", roles: ["OWNER", "MANAGER"] },
  { prefix: "/subscription", roles: ["OWNER", "MANAGER"] },
  { prefix: "/transactions", roles: ["OWNER", "MANAGER", "CASHIER"] },
  { prefix: "/audit-logs", roles: ["OWNER", "MANAGER"] }
];

export const protectedApiRoutes: ProtectedRoute[] = [
  { prefix: "/api/dashboard", roles: ["OWNER", "MANAGER"] },
  { prefix: "/api/attendance", roles: ["OWNER", "MANAGER", "CASHIER", "KITCHEN", "STAFF"] },
  { prefix: "/api/pos", roles: ["OWNER", "MANAGER", "CASHIER"] },
  { prefix: "/api/orders", roles: ["OWNER", "MANAGER", "CASHIER", "KITCHEN"] },
  { prefix: "/api/members", roles: ["OWNER", "MANAGER", "CASHIER"] },
  { prefix: "/api/products", roles: ["OWNER", "MANAGER", "CASHIER"] },
  { prefix: "/api/inventory", roles: ["OWNER", "MANAGER"] },
  { prefix: "/api/tables", roles: ["OWNER", "MANAGER", "CASHIER"] },
  { prefix: "/api/staff", roles: ["OWNER", "MANAGER"] },
  { prefix: "/api/settings", roles: ["OWNER", "MANAGER"] },
  { prefix: "/api/reports", roles: ["OWNER", "MANAGER"] },
  { prefix: "/api/expenses", roles: ["OWNER", "MANAGER"] },
  { prefix: "/api/transactions", roles: ["OWNER", "MANAGER", "CASHIER"] },
  { prefix: "/api/audit-logs", roles: ["OWNER", "MANAGER"] },
  { prefix: "/api/outlets/current", roles: ["OWNER", "MANAGER"] },
  { prefix: "/api/subscription", roles: ["OWNER", "MANAGER"] },
  { prefix: "/api/export", roles: ["OWNER", "MANAGER"] },
  { prefix: "/api/uploads", roles: ["OWNER", "MANAGER"] }
];

export const publicApiPrefixes = [
  "/api/auth",
  "/api/menu",
  "/api/orders/qr",
  "/api/payments/mock"
];

export function isAccessRole(value: unknown): value is AccessRole {
  return value === "ADMIN" || value === "OWNER" || value === "MANAGER" || value === "CASHIER" || value === "KITCHEN" || value === "STAFF";
}

export function findProtectedPageRoute(pathname: string) {
  return findProtectedRoute(pathname, protectedPageRoutes);
}

export function findProtectedApiRoute(pathname: string) {
  if (publicApiPrefixes.some((prefix) => matchesPrefix(pathname, prefix))) {
    return undefined;
  }

  return findProtectedRoute(pathname, protectedApiRoutes);
}

export function canAccessRoute(role: AccessRole, route: ProtectedRoute) {
  if (role === "ADMIN") return true;
  return route.roles.includes(role);
}

function findProtectedRoute(pathname: string, routes: ProtectedRoute[]) {
  return routes.find((route) => matchesPrefix(pathname, route.prefix));
}

function matchesPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}
