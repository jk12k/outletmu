import { CoffeeSectionHeading } from "@/components/coffee/coffee-section-heading";
import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import type { CoffeeLanguage, CoffeeTestimonial } from "@/types/coffee";

export function CoffeeTestimonialSection({ items, lang }: { items: CoffeeTestimonial[]; lang: CoffeeLanguage }) {
  const copy = getCoffeeCopy(lang);

  return (
    <section className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <CoffeeSectionHeading eyebrow={copy.testimonialEyebrow} title={copy.testimonialTitle} description={copy.testimonialDisclaimer} />
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {items.map((item) => (
            <blockquote key={item.id} className="rounded-2xl border border-[#f1d19a]/16 bg-[#fff7e8]/8 p-6 shadow-[0_20px_55px_rgba(0,0,0,0.18)]">
              <p className="text-lg font-semibold leading-8 text-[#fff7e8]">
                &ldquo;{lang === "id" ? item.quoteId : item.quoteEn}&rdquo;
              </p>
              <footer className="mt-6 border-t border-[#fff7e8]/10 pt-4">
                <p className="font-black text-[#f1d19a]">{item.name}</p>
                <p className="mt-1 text-sm text-[#efe0c3]/64">{lang === "id" ? item.labelId : item.labelEn}</p>
              </footer>
            </blockquote>
          ))}
        </div>
      </div>
    </section>
  );
}
