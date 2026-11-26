import { ArrowRight, MessageCircle } from "lucide-react";
import { CoffeeHero3D } from "@/components/coffee/coffee-hero-3d";
import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import { buildCoffeeWhatsAppUrl } from "@/lib/coffee/coffee-whatsapp";
import type { CoffeeLandingData, CoffeeLanguage } from "@/types/coffee";

export function CoffeeHeroSection({ data, lang }: { data: CoffeeLandingData; lang: CoffeeLanguage }) {
  const copy = getCoffeeCopy(lang);
  const whatsappUrl = buildCoffeeWhatsAppUrl({
    phone: data.outlet.whatsappPhone,
    outletName: data.outlet.name,
    lang
  });
  const title =
    lang === "id"
      ? `${data.outlet.name} untuk cerita yang lebih hangat.`
      : `Coffee for slower evenings at ${data.outlet.name}.`;
  const subtitle = lang === "id" ? data.outlet.taglineId : data.outlet.taglineEn;
  const description = lang === "id" ? data.outlet.descriptionId : data.outlet.descriptionEn;

  return (
    <section id="home" className="relative isolate overflow-hidden px-4 pb-16 pt-12 sm:px-6 sm:pb-20 lg:px-8">
      <div
        className="absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(circle at 20% 4%, rgba(241,209,154,0.18), transparent 24rem), radial-gradient(circle at 84% 18%, rgba(142,161,125,0.14), transparent 22rem), linear-gradient(180deg, #1b110c 0%, #27170f 58%, #1b110c 100%)"
        }}
      />
      <div className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-[linear-gradient(180deg,rgba(27,17,12,0),#22150f)]" />
      <div className="mx-auto grid min-h-[84dvh] max-w-7xl items-center gap-10 py-8 lg:grid-cols-[1fr_0.86fr] lg:gap-12">
        <div className="max-w-3xl">
          <p className="inline-flex rounded-full border border-[#f1d19a]/24 bg-[#f1d19a]/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-[#f1d19a]">
            {copy.heroEyebrow}
          </p>
          <h1 className="mt-6 text-balance text-5xl font-black leading-[0.96] tracking-normal text-[#fff7e8] sm:text-6xl lg:text-7xl">
            {title}
          </h1>
          <p className="mt-5 max-w-2xl text-xl font-semibold leading-8 text-[#f1d19a]">{subtitle}</p>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[#efe0c3]/76 sm:text-lg">{description}</p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#f1d19a] px-6 text-sm font-black text-[#21150f] shadow-[0_22px_50px_rgba(241,209,154,0.24)] transition hover:bg-[#ffdfa6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a]"
            >
              <MessageCircle className="size-4" />
              {copy.whatsapp}
            </a>
            <a
              href="#menu"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-[#fff7e8]/18 bg-[#fff7e8]/8 px-6 text-sm font-bold text-[#fff7e8] transition hover:bg-[#fff7e8]/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a]"
            >
              {copy.heroSecondaryCta}
              <ArrowRight className="size-4" />
            </a>
          </div>
        </div>

        <CoffeeHero3D outletName={data.outlet.name} />
      </div>
    </section>
  );
}
