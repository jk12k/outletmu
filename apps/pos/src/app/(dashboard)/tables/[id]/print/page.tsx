import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Role } from "@prisma/client";
import { PrintButton } from "@/components/tables/print-button";
import { Button } from "@/components/ui/button";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { buildTableMenuUrl, generateQrPngDataUrl } from "@/lib/qr";

export const dynamic = "force-dynamic";

type PrintPageProps = {
  params: Promise<{ id: string }>;
};

export default async function TableQrPrintPage({ params }: PrintPageProps) {
  const auth = await requireAuth([Role.OWNER, Role.MANAGER]);
  if (!auth.ok) notFound();

  const { id } = await params;
  const table = await prisma.outletTable.findFirst({
    where: {
      id,
      outletId: auth.user.outletId
    },
    include: {
      outlet: true
    }
  });

  if (!table) notFound();

  const menuUrl = buildTableMenuUrl(table.outlet.slug, table.token);
  const qrDataUrl = await generateQrPngDataUrl(menuUrl);
  const shortUrl = menuUrl.replace(/^https?:\/\//, "").split("?")[0];

  return (
    <main className="fixed inset-0 z-[100] overflow-auto bg-background p-5 text-foreground print:static print:bg-white print:p-0">
      <style>{`@page { size: 10cm 15cm; margin: 0; }`}</style>
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 print:hidden">
        <Link href="/tables">
          <Button variant="outline">
            <ArrowLeft className="size-4" />
            Kembali
          </Button>
        </Link>
        <PrintButton />
      </div>

      <section className="mx-auto mt-6 flex min-h-[calc(100dvh-96px)] max-w-3xl items-center justify-center print:mt-0 print:min-h-0">
        <div className="w-[10cm] min-h-[15cm] rounded-[28px] border border-slate-200 bg-white p-6 text-center text-slate-950 shadow-panel print:shadow-none">
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-emerald-700">Outletmu QR Order</p>
          <h1 className="mt-4 text-3xl font-semibold">{table.outlet.name}</h1>
          <p className="mt-2 text-lg font-medium text-slate-600">{table.name}</p>

          <div className="mx-auto mt-6 flex size-[7cm] items-center justify-center rounded-[24px] border border-slate-200 bg-white p-3">
            <Image src={qrDataUrl} alt={`QR ${table.name}`} width={640} height={640} className="size-full object-contain" unoptimized />
          </div>

          <h2 className="mt-6 text-2xl font-semibold">Scan untuk pesan dari meja ini</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Arahkan kamera ke QR, pilih menu, isi nama, lalu konfirmasi order. Staff akan memproses dari dashboard.
          </p>
          <p className="mt-5 break-all text-xs font-medium text-slate-500">{shortUrl}</p>
        </div>
      </section>
    </main>
  );
}
