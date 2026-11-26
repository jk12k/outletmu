import { CoffeeProductCard } from "@/components/coffee/coffee-product-card";
import { CoffeeSectionHeading } from "@/components/coffee/coffee-section-heading";
import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import type { CoffeeLanguage, CoffeeProduct } from "@/types/coffee";

export function CoffeeMenuSection({ products, lang }: { products: CoffeeProduct[]; lang: CoffeeLanguage }) {
  const copy = getCoffeeCopy(lang);

  return (
    <section id="menu" className="px-4 py-20 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <CoffeeSectionHeading eyebrow={copy.menuEyebrow} title={copy.menuTitle} description={copy.menuDescription} />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.slice(0, 8).map((product, index) => (
            <CoffeeProductCard key={product.id} product={product} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
}
