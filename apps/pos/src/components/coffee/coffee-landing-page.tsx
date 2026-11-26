"use client";

import { useEffect, useState } from "react";
import { CoffeeExperienceSection } from "@/components/coffee/coffee-experience-section";
import { CoffeeFinalCta } from "@/components/coffee/coffee-final-cta";
import { CoffeeFooter } from "@/components/coffee/coffee-footer";
import { CoffeeGallerySection } from "@/components/coffee/coffee-gallery-section";
import { CoffeeHeroSection } from "@/components/coffee/coffee-hero-section";
import { CoffeeLocationSection } from "@/components/coffee/coffee-location-section";
import { CoffeeMenuSection } from "@/components/coffee/coffee-menu-section";
import { CoffeeNavbar } from "@/components/coffee/coffee-navbar";
import { CoffeePromoSection } from "@/components/coffee/coffee-promo-section";
import { CoffeeStorySection } from "@/components/coffee/coffee-story-section";
import { CoffeeTestimonialSection } from "@/components/coffee/coffee-testimonial-section";
import type { CoffeeLandingData, CoffeeLanguage } from "@/types/coffee";

const COFFEE_LANGUAGE_STORAGE_KEY = "tokomu:coffee-landing-lang";

export function CoffeeLandingPage({ data }: { data: CoffeeLandingData }) {
  const [lang, setLang] = useState<CoffeeLanguage>("id");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(COFFEE_LANGUAGE_STORAGE_KEY);
      if (saved === "id" || saved === "en") {
        setLang(saved);
      }
    } catch {
      setLang("id");
    }
  }, []);

  function handleLangChange(nextLang: CoffeeLanguage) {
    setLang(nextLang);

    try {
      window.localStorage.setItem(COFFEE_LANGUAGE_STORAGE_KEY, nextLang);
    } catch {
      // Language persistence is optional; the page still works without it.
    }
  }

  return (
    <main className="min-h-dvh overflow-x-hidden bg-[#1b110c] text-[#fff7e8] [color-scheme:dark]">
      <CoffeeNavbar data={data} lang={lang} onLangChange={handleLangChange} />
      <CoffeeHeroSection data={data} lang={lang} />
      <CoffeeStorySection data={data} lang={lang} />
      <CoffeeMenuSection products={data.products} lang={lang} />
      <CoffeeExperienceSection items={data.experiences} lang={lang} />
      <CoffeePromoSection data={data} lang={lang} />
      <CoffeeGallerySection items={data.gallery} lang={lang} />
      <CoffeeTestimonialSection items={data.testimonials} lang={lang} />
      <CoffeeLocationSection data={data} lang={lang} />
      <CoffeeFinalCta data={data} lang={lang} />
      <CoffeeFooter data={data} lang={lang} />
    </main>
  );
}
