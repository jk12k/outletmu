import { Clock3, Coffee, MapPin, MessageCircle } from "lucide-react";
import { CoffeeSectionHeading } from "@/components/coffee/coffee-section-heading";
import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import type { CoffeeExperienceItem, CoffeeLanguage } from "@/types/coffee";

const experienceIcons = [Coffee, MapPin, Clock3, MessageCircle];

export function CoffeeExperienceSection({ items, lang }: { items: CoffeeExperienceItem[]; lang: CoffeeLanguage }) {
  const copy = getCoffeeCopy(lang);

  return (
    <section className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <CoffeeSectionHeading eyebrow={copy.experienceEyebrow} title={copy.experienceTitle} />
        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {items.map((item, index) => {
            const Icon = experienceIcons[index % experienceIcons.length];
            return (
              <article key={item.id} className="rounded-2xl border border-[#f1d19a]/16 bg-[#fff7e8]/8 p-5 shadow-[0_20px_55px_rgba(0,0,0,0.18)]">
                <div className="flex size-12 items-center justify-center rounded-2xl bg-[#f1d19a] text-[#21150f]">
                  <Icon className="size-5" />
                </div>
                <h3 className="mt-5 text-lg font-black tracking-normal text-[#fff7e8]">{lang === "id" ? item.titleId : item.titleEn}</h3>
                <p className="mt-3 text-sm leading-6 text-[#efe0c3]/70">{lang === "id" ? item.descriptionId : item.descriptionEn}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
