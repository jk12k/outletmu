import { randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import { Role } from "@prisma/client";
import { apiSuccess, jsonError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const maxFileSize = 3 * 1024 * 1024;
const uploadDirectory = join(process.cwd(), "public", "uploads", "products");
const allowedTypes = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"]
]);

export async function POST(request: Request) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");

  if (!(file instanceof File)) {
    return jsonError("File gambar wajib diunggah.", 400);
  }

  const extension = allowedTypes.get(file.type);
  if (!extension || file.size <= 0 || file.size > maxFileSize) {
    return jsonError("Gunakan JPG, PNG, atau WEBP maksimal 3MB.", 400);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const filename = `product-${Date.now()}-${randomBytes(8).toString("hex")}.${extension}`;

  try {
    await mkdir(uploadDirectory, { recursive: true });
    await writeFile(join(uploadDirectory, filename), buffer, { flag: "wx" });
  } catch {
    return jsonError("Foto gagal diunggah.", 500);
  }

  return apiSuccess({ imageUrl: `/uploads/products/${filename}` }, 201);
}
