import { CoffeeSectionHeading } from "@/components/coffee/coffee-section-heading";
import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import type { CoffeeGalleryItem, CoffeeLanguage } from "@/types/coffee";

export function CoffeeGallerySection({ items, lang }: { items: CoffeeGalleryItem[]; lang: CoffeeLanguage }) {
  const copy = getCoffeeCopy(lang);

  return (
    <section id="gallery" className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <CoffeeSectionHeading eyebrow={copy.galleryEyebrow} title={copy.galleryTitle} />
        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item, index) => (
            <article
              key={item.id}
              className={`relative min-h-72 overflow-hidden rounded-2xl border border-[#f1d19a]/16 bg-cover bg-center p-5 shadow-[0_24px_70px_rgba(0,0,0,0.22)] ${
                index === 0 ? "lg:row-span-2 lg:min-h-[36rem]" : ""
              }`}
              style={{
                backgroundImage: item.imageUrl
                  ? `linear-gradient(180deg, rgba(27,17,12,0.1), rgba(27,17,12,0.76)), url("${item.imageUrl.replace(/"/g, "%22")}")`
                  : getGalleryGradient(item.tone)
              }}
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_28%_14%,rgba(255,247,232,0.2),transparent_16rem)]" />
              <div className="relative flex h-full min-h-60 flex-col justify-end">
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#f1d19a]">{item.tone}</p>
                <h3 className="mt-2 text-2xl font-black leading-tight tracking-normal text-[#fff7e8]">
                  {lang === "id" ? item.titleId : item.titleEn}
                </h3>
                <p className="mt-3 text-sm leading-6 text-[#efe0c3]/76">{lang === "id" ? item.captionId : item.captionEn}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function getGalleryGradient(tone: CoffeeGalleryItem["tone"]) {
  const gradients = {
    espresso: "linear-gradient(145deg, #170f0b, #4f2c19 62%, #b17739)",
    cream: "linear-gradient(145deg, #d7b985, #7a5128 54%, #20130d)",
    amber: "linear-gradient(145deg, #f1d19a, #b17739 50%, #27170f)",
    olive: "linear-gradient(145deg, #8ea17d, #4a5633 48%, #1b110c)",
    charcoal: "linear-gradient(145deg, #21150f, #48301e 58%, #11100d)"
  };

  return gradients[tone];
}
