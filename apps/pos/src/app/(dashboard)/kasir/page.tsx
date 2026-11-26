import type { Viewport } from "next";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { PosTerminal } from "@/components/pos/pos-terminal";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#166b55"
};

export default async function PosPage() {
  const session = await getServerSession(authOptions);

  return session?.user?.id && session.user.outletId ? (
    <PosTerminal cartScope={{ outletId: session.user.outletId, userId: session.user.id }} />
  ) : (
    <PosTerminal />
  );
}
