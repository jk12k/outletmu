import { MessageCircle } from "lucide-react";
import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import { buildCoffeeWhatsAppUrl } from "@/lib/coffee/coffee-whatsapp";
import type { CoffeeLandingData, CoffeeLanguage } from "@/types/coffee";

export function CoffeeFinalCta({ data, lang }: { data: CoffeeLandingData; lang: CoffeeLanguage }) {
  const copy = getCoffeeCopy(lang);
  const whatsappUrl = buildCoffeeWhatsAppUrl({
    phone: data.outlet.whatsappPhone,
    outletName: data.outlet.name,
    lang
  });
  const title = lang === "id" ? `${copy.finalCtaLabel} ke ${data.outlet.name}?` : `${copy.finalCtaLabel} ${data.outlet.name}?`;

  return (
    <section className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl rounded-[1.75rem] border border-[#f1d19a]/18 bg-[radial-gradient(circle_at_20%_20%,rgba(241,209,154,0.2),transparent_18rem),linear-gradient(135deg,#2b1a12,#1b110c)] px-6 py-14 text-center shadow-[0_34px_90px_rgba(0,0,0,0.28)] sm:px-10">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-[#d7b985]">WhatsApp</p>
        <h2 className="mx-auto mt-4 max-w-3xl text-balance text-4xl font-black leading-tight tracking-normal text-[#fff7e8] sm:text-5xl">
          {title}
        </h2>
        <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-[#efe0c3]/76">
          {lang === "id"
            ? "Tanya menu favorit, jam buka, atau rekomendasi minuman langsung dari WhatsApp."
            : "Ask about favorite menus, opening hours, or drink recommendations directly on WhatsApp."}
        </p>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-8 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#f1d19a] px-7 text-sm font-black text-[#21150f] transition hover:bg-[#ffdfa6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a]"
        >
          <MessageCircle className="size-4" />
          {copy.whatsapp}
        </a>
      </div>
    </section>
  );
}
