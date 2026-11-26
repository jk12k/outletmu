import { CoffeeSectionHeading } from "@/components/coffee/coffee-section-heading";
import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import type { CoffeeLandingData, CoffeeLanguage } from "@/types/coffee";

export function CoffeeStorySection({ data, lang }: { data: CoffeeLandingData; lang: CoffeeLanguage }) {
  const copy = getCoffeeCopy(lang);
  const description = lang === "id" ? data.outlet.descriptionId : data.outlet.descriptionEn;

  return (
    <section id="story" className="relative overflow-hidden px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.85fr_1fr] lg:items-end">
        <CoffeeSectionHeading eyebrow={copy.storyEyebrow} title={copy.storyTitle} align="left" />
        <div className="rounded-2xl border border-[#f1d19a]/16 bg-[#fff7e8]/8 p-6 shadow-[0_24px_70px_rgba(0,0,0,0.24)] backdrop-blur sm:p-8">
          <p className="text-xl leading-9 text-[#fff7e8]">{description}</p>
          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            {["Small Batch", "Daily Brew", data.outlet.city].map((item) => (
              <div key={item} className="rounded-xl border border-[#fff7e8]/12 bg-[#1b110c]/50 px-4 py-4">
                <p className="text-sm font-bold text-[#f1d19a]">{item}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
