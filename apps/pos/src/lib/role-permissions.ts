export const destructiveActionAccessMessage = "Akses hanya untuk Owner, Manager, atau Admin";

const destructiveActionRoles = new Set(["OWNER", "MANAGER", "ADMIN"]);

export function canManageDestructiveActions(role: unknown) {
  return typeof role === "string" && destructiveActionRoles.has(role.toUpperCase());
}

export const canDelete = canManageDestructiveActions;
export const canEditProduct = canManageDestructiveActions;
export const canVoidTransaction = canManageDestructiveActions;
