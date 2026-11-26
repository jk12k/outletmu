import { getCoffeeCopy } from "@/lib/coffee/coffee-copy";
import type { CoffeeLandingData, CoffeeLanguage } from "@/types/coffee";

export function CoffeeFooter({ data, lang }: { data: CoffeeLandingData; lang: CoffeeLanguage }) {
  const copy = getCoffeeCopy(lang);

  return (
    <footer className="border-t border-[#f1d19a]/14 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 text-sm text-[#efe0c3]/66 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-black text-[#fff7e8]">{data.outlet.name}</p>
          <p className="mt-1">{data.outlet.address}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a href="#story" className="transition hover:text-[#fff7e8]">
            {copy.navStory}
          </a>
          <a href="#menu" className="transition hover:text-[#fff7e8]">
            {copy.navMenu}
          </a>
          <a href="#location" className="transition hover:text-[#fff7e8]">
            {copy.navLocation}
          </a>
        </div>
        <p>
          {copy.poweredBy} · {new Date().getFullYear()}
        </p>
      </div>
    </footer>
  );
}
