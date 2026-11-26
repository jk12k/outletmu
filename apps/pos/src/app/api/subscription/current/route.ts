import { Role } from "@prisma/client";
import { requireAuth } from "@/lib/auth-guard";
import { apiSuccess } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { serializeSubscription } from "@/lib/serializers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) return auth.response;

  const subscription = await prisma.subscription.findUnique({
    where: { outletId: auth.user.outletId }
  });

  return apiSuccess({ subscription: serializeSubscription(subscription) });
}
