import { Clock3, MapPin, MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import { CoffeeSectionHeading } from "@/components/coffee/coffee-section-heading";
import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import { buildCoffeeWhatsAppUrl } from "@/lib/coffee/coffee-whatsapp";
import type { CoffeeLandingData, CoffeeLanguage } from "@/types/coffee";

export function CoffeeLocationSection({ data, lang }: { data: CoffeeLandingData; lang: CoffeeLanguage }) {
  const copy = getCoffeeCopy(lang);
  const whatsappUrl = buildCoffeeWhatsAppUrl({
    phone: data.outlet.whatsappPhone,
    outletName: data.outlet.name,
    lang
  });

  return (
    <section id="location" className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.8fr_1fr] lg:items-center">
        <CoffeeSectionHeading eyebrow={copy.locationEyebrow} title={copy.locationTitle} align="left" />
        <div className="rounded-[1.75rem] border border-[#f1d19a]/18 bg-[#fff7e8]/8 p-6 shadow-[0_28px_80px_rgba(0,0,0,0.24)] sm:p-8">
          <div className="grid gap-4 sm:grid-cols-3">
            <InfoTile icon={<MapPin className="size-5" />} label={copy.addressLabel} value={data.outlet.address} />
            <InfoTile icon={<Clock3 className="size-5" />} label={copy.hoursLabel} value={data.outlet.openingHours} />
            <InfoTile icon={<MessageCircle className="size-5" />} label={copy.contactLabel} value={data.outlet.whatsappPhone} />
          </div>
          <div className="mt-6 rounded-2xl border border-[#fff7e8]/12 bg-[linear-gradient(135deg,#2f1d14,#1b110c)] p-5">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#d7b985]">{data.outlet.city}</p>
            <p className="mt-3 max-w-2xl text-lg leading-8 text-[#fff7e8]">
              {lang === "id"
                ? "Datang untuk menikmati menu favorit, atau hubungi kami dulu untuk tanya jam buka dan rekomendasi minuman."
                : "Visit for daily favorites, or contact us first to ask about opening hours and drink recommendations."}
            </p>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#f1d19a] px-6 text-sm font-black text-[#21150f] transition hover:bg-[#ffdfa6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f1d19a]"
            >
              <MessageCircle className="size-4" />
              {copy.whatsapp}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function InfoTile({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#fff7e8]/12 bg-[#1b110c]/56 p-4">
      <div className="flex size-11 items-center justify-center rounded-2xl bg-[#f1d19a] text-[#21150f]">{icon}</div>
      <p className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-[#d7b985]">{label}</p>
      <p className="mt-2 text-sm font-semibold leading-6 text-[#fff7e8]">{value}</p>
    </div>
  );
}
