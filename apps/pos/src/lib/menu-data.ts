import { validateMenuSession, type MenuSessionFailure } from "@/lib/menu-session";
import { prisma } from "@/lib/prisma";
import { serializeCategory, serializeOutlet, serializeProduct, serializeTable } from "@/lib/serializers";
import type { Category, Outlet, Product, Table } from "@/types/outletmu";

export type MenuData = {
  outlet: Outlet;
  table: Table;
  categories: Category[];
  products: Product[];
  menuSessionExpiresAt: string;
};

export type MenuDataResult = { ok: true; data: MenuData } | MenuSessionFailure;

export async function getMenuData(outletSlug: string, sessionToken?: string | null): Promise<MenuDataResult> {
  const sessionResult = await validateMenuSession({
    token: sessionToken,
    outletSlug
  });

  if (!sessionResult.ok) {
    return sessionResult;
  }

  const { session } = sessionResult;
  const outlet = await prisma.outlet.findUnique({
    where: { id: session.outletId },
    include: {
      categories: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" }
      },
      products: {
        where: {
          isActive: true,
          availability: { not: "HIDDEN" }
        },
        orderBy: [{ categoryId: "asc" }, { name: "asc" }],
        include: {
          options: {
            orderBy: { sortOrder: "asc" },
            include: { values: { orderBy: { sortOrder: "asc" } } }
          }
        }
      }
    }
  });

  if (!outlet || !session.table) {
    return {
      ok: false,
      code: "INVALID_MENU_SESSION",
      message: "Sesi menu tidak valid. Silakan scan QR ulang."
    };
  }

  const serializedOutlet = serializeOutlet(outlet);
  const serializedTable = serializeTable(session.table) as Table;

  return {
    ok: true,
    data: {
      outlet: {
        id: serializedOutlet.id,
        slug: serializedOutlet.slug,
        name: serializedOutlet.name,
        brandName: serializedOutlet.brandName,
        type: "cafe",
        address: serializedOutlet.address,
        city: serializedOutlet.city,
        phone: serializedOutlet.phone,
        plan: "business-custom",
        isOpen: serializedOutlet.isOpen,
        openHours: serializedOutlet.openHours,
        averagePrepTimeMinutes: serializedOutlet.averagePrepTimeMinutes,
        serviceChargePercent: serializedOutlet.serviceChargePercent,
        taxPercent: serializedOutlet.taxPercent,
        tables: [serializedTable]
      },
      table: serializedTable,
      categories: outlet.categories.map((category) => serializeCategory(category) as Category),
      products: outlet.products.map((product) => serializeProduct(product) as Product),
      menuSessionExpiresAt: session.expiresAt.toISOString()
    }
  };
}
