import { Role } from "@prisma/client";
import {
  databaseInactiveMessage,
  isDatabaseUnavailableError,
  jsonError,
  slugifyFilePart
} from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { buildTableMenuUrl, generateQrPngDataUrl, generateQrSvg } from "@/lib/qr";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "png" ? "png" : "svg";

  try {
    const table = await prisma.outletTable.findFirst({
      where: {
        id,
        outletId: auth.user.outletId
      },
      include: {
        outlet: true
      }
    });

    if (!table) return jsonError("Meja tidak ditemukan.", 404);

    const url = buildTableMenuUrl(table.outlet.slug, table.token);
    const filename = `outletmu-${slugifyFilePart(table.outlet.slug)}-${slugifyFilePart(table.name || table.number)}.${format}`;

    if (format === "png") {
      const dataUrl = await generateQrPngDataUrl(url);
      const base64 = dataUrl.split(",")[1] ?? "";
      const buffer = Buffer.from(base64, "base64");

      return new Response(buffer, {
        headers: {
          "Content-Type": "image/png",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store"
        }
      });
    }

    const svg = await generateQrSvg(url);

    return new Response(svg, {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store"
      }
    });
  } catch (error) {
    if (isDatabaseUnavailableError(error)) {
      return jsonError(databaseInactiveMessage, 503);
    }

    return jsonError("Gagal membuat file QR meja.", 500);
  }
}
