import Link from "next/link";
import { LogIn, QrCode } from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-background px-5 py-8 text-foreground">
      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-md flex-col items-center justify-center text-center">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <QrCode className="size-8" />
        </div>
        <h1 className="mt-6 text-2xl font-semibold tracking-normal">Scan QR untuk membuka menu</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Menu hanya bisa dibuka melalui QR di meja/outlet.
        </p>
        <Link
          href="/login"
          className="mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-soft transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogIn className="size-4" />
          Masuk
        </Link>
      </div>
    </main>
  );
}
