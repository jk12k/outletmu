import { MessageCircle } from "lucide-react";
import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import { buildCoffeeWhatsAppUrl } from "@/lib/coffee/coffee-whatsapp";
import type { CoffeeLandingData, CoffeeLanguage } from "@/types/coffee";

export function CoffeePromoSection({ data, lang }: { data: CoffeeLandingData; lang: CoffeeLanguage }) {
  const copy = getCoffeeCopy(lang);
  const featured = data.products[0];
  const whatsappUrl = buildCoffeeWhatsAppUrl({
    phone: data.outlet.whatsappPhone,
    outletName: data.outlet.name,
    lang
  });

  return (
    <section className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl overflow-hidden rounded-[1.75rem] border border-[#f1d19a]/18 bg-[linear-gradient(135deg,#f1d19a,#b17739_46%,#2b1a12)] shadow-[0_34px_90px_rgba(0,0,0,0.28)]">
        <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1fr_0.75fr] lg:p-12">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-[#2b1a12]/72">{copy.promoEyebrow}</p>
            <h2 className="mt-3 text-balance text-4xl font-black leading-tight tracking-normal text-[#21150f] sm:text-5xl">
              {featured?.name || copy.promoTitle}
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-7 text-[#2b1a12]/78 sm:text-lg">
              {featured?.description || copy.promoDescription}
            </p>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-8 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#21150f] px-6 text-sm font-black text-[#fff7e8] transition hover:bg-[#3a2418] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#21150f]"
            >
              <MessageCircle className="size-4" />
              {copy.whatsapp}
            </a>
          </div>
          <div className="relative min-h-64 overflow-hidden rounded-2xl bg-[#21150f]/90 p-6">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_26%_18%,rgba(255,247,232,0.26),transparent_14rem),radial-gradient(circle_at_82%_70%,rgba(142,161,125,0.32),transparent_12rem)]" />
            <div className="relative flex h-full flex-col justify-between">
              <span className="w-max rounded-full border border-[#fff7e8]/18 bg-[#fff7e8]/10 px-3 py-1 text-xs font-bold text-[#f1d19a]">
                {featured?.category || "Signature"}
              </span>
              <div>
                <p className="text-5xl font-black leading-none text-[#fff7e8]">01</p>
                <p className="mt-3 max-w-xs text-sm leading-6 text-[#efe0c3]/72">
                  {lang === "id"
                    ? "Highlight bulanan yang bisa kamu tanyakan langsung lewat WhatsApp."
                    : "A monthly highlight you can ask about directly through WhatsApp."}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
