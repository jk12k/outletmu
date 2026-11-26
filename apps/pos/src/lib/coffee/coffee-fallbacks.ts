import type {
  CoffeeExperienceItem,
  CoffeeGalleryItem,
  CoffeeOutlet,
  CoffeeProduct,
  CoffeeTestimonial
} from "@/types/coffee";
import { getStableProductImageBySku, productImagePlaceholders } from "@/lib/product-image";

export const COFFEE_DEFAULT_WHATSAPP = "6281291960227";
export const COFFEE_DEFAULT_ADDRESS = "Jakarta, Indonesia";
export const COFFEE_DEFAULT_OPENING_HOURS = "Setiap hari, 08.00–22.00";

export function getOutletFallback(slug: string, outletName?: string): Pick<
  CoffeeOutlet,
  "name" | "taglineId" | "taglineEn" | "descriptionId" | "descriptionEn" | "address" | "city" | "openingHours" | "whatsappPhone"
> {
  const name = outletName?.trim() || (slug === "kopi-senja" ? "Kopi Senja" : "Coffee Shop");

  return {
    name,
    taglineId: "Kopi hangat, cerita senja, dan rasa yang dekat.",
    taglineEn: "Warm coffee, slow evenings, and familiar flavors.",
    descriptionId:
      "Berawal dari kebiasaan sederhana: secangkir kopi sebelum hari dimulai dan tempat kecil untuk bertukar cerita. Kami meracik rasa yang akrab, dibuat dengan bahan pilihan, dan disajikan dengan hati.",
    descriptionEn:
      "It started with a simple ritual: a cup before the day begins and a small space to share stories. We craft familiar flavors with selected ingredients and serve them with care.",
    address: COFFEE_DEFAULT_ADDRESS,
    city: "Jakarta",
    openingHours: COFFEE_DEFAULT_OPENING_HOURS,
    whatsappPhone: COFFEE_DEFAULT_WHATSAPP
  };
}

export function getProductFallbacks(): CoffeeProduct[] {
  return [
    {
      id: "fallback-kopi-susu-gula-aren",
      name: "Kopi Susu Gula Aren",
      category: "Signature",
      price: 29000,
      description: "Espresso lembut, susu creamy, dan manis gula aren yang hangat.",
      imageUrl: getStableProductImageBySku("COF-SENJA-SUSU")
    },
    {
      id: "fallback-cafe-latte",
      name: "Cafe Latte",
      category: "Classic",
      price: 32000,
      description: "Kopi susu klasik dengan tekstur halus untuk rutinitas pagi.",
      imageUrl: getStableProductImageBySku("COF-LAT-REG")
    },
    {
      id: "fallback-americano-ice",
      name: "Americano Ice",
      category: "Black Coffee",
      price: 24000,
      description: "Espresso clean dengan karakter ringan dan aftertaste nyaman.",
      imageUrl: getStableProductImageBySku("COF-ICE-AMR")
    },
    {
      id: "fallback-matcha-latte",
      name: "Matcha Latte",
      category: "Non Coffee",
      price: 33000,
      description: "Matcha creamy yang earthy, lembut, dan tidak terlalu manis.",
      imageUrl: getStableProductImageBySku("NCO-MAT-LAT")
    }
  ];
}

export function getCoffeeGalleryFallback(outletName: string, imageUrls: string[] = []): CoffeeGalleryItem[] {
  const items: CoffeeGalleryItem[] = [
    {
      id: "gallery-bar",
      titleId: `Bar ${outletName}`,
      titleEn: `${outletName} Bar`,
      captionId: "Ritual seduh harian dengan aroma espresso yang dekat.",
      captionEn: "Daily brewing ritual with a familiar espresso aroma.",
      imageUrl: imageUrls[0] ?? getStableProductImageBySku("COF-SENJA-SUSU") ?? productImagePlaceholders.coffee,
      tone: "espresso"
    },
    {
      id: "gallery-signature",
      titleId: "Signature Favorit",
      titleEn: "Signature Favorite",
      captionId: "Menu yang dibuat untuk dibawa pulang atau dinikmati pelan.",
      captionEn: "Made for takeaway or for slowing down in the shop.",
      imageUrl: imageUrls[1] ?? getStableProductImageBySku("COF-CAP-REG") ?? productImagePlaceholders.coffee,
      tone: "amber"
    },
    {
      id: "gallery-corner",
      titleId: "Sudut Cerita",
      titleEn: "Story Corner",
      captionId: "Tempat kecil untuk jeda, kerja singkat, dan obrolan sore.",
      captionEn: "A small corner for pauses, quick work, and evening talks.",
      imageUrl: imageUrls[2] ?? getStableProductImageBySku("FOO-RBO-KTS") ?? productImagePlaceholders.food,
      tone: "cream"
    },
    {
      id: "gallery-daily",
      titleId: "Kopi Harian",
      titleEn: "Daily Coffee",
      captionId: "Rasa konsisten untuk rutinitas yang tidak perlu rumit.",
      captionEn: "Consistent flavors for rituals that do not need to be complicated.",
      imageUrl: imageUrls[3] ?? getStableProductImageBySku("COF-AMR-HOT") ?? productImagePlaceholders.coffee,
      tone: "olive"
    },
    {
      id: "gallery-evening",
      titleId: "Sore yang Hangat",
      titleEn: "Warmer Evenings",
      captionId: "Cahaya senja, cup hangat, dan cerita yang mengalir.",
      captionEn: "Evening light, a warm cup, and stories that flow.",
      imageUrl: imageUrls[4] ?? getStableProductImageBySku("NCO-LEM-TEA") ?? productImagePlaceholders.nonCoffee,
      tone: "charcoal"
    }
  ];

  return items;
}

export function getCoffeeTestimonialsFallback(): CoffeeTestimonial[] {
  return [
    {
      id: "community-after-work",
      quoteId: "Tempat paling nyaman untuk kopi sore setelah kerja.",
      quoteEn: "The most comfortable stop for an after-work coffee.",
      name: "Raka",
      labelId: "Pelanggan harian",
      labelEn: "Daily guest"
    },
    {
      id: "community-consistent",
      quoteId: "Kopi susunya konsisten, manisnya pas, dan selalu gampang dipesan.",
      quoteEn: "The milk coffee is consistent, balanced, and always easy to ask about.",
      name: "Dini",
      labelId: "Tetangga sekitar",
      labelEn: "Neighborhood regular"
    },
    {
      id: "community-warm",
      quoteId: "Simple, hangat, dan rasanya selalu bikin balik lagi.",
      quoteEn: "Simple, warm, and the taste always brings me back.",
      name: "Ari",
      labelId: "Cerita pelanggan",
      labelEn: "Guest story"
    }
  ];
}

export function getCoffeeExperienceItems(): CoffeeExperienceItem[] {
  return [
    {
      id: "crafted-daily",
      titleId: "Diracik setiap hari",
      titleEn: "Crafted daily",
      descriptionId: "Setiap cup dibuat dengan ritme bar yang rapi dan bahan yang dijaga kualitasnya.",
      descriptionEn: "Every cup is prepared with a careful bar rhythm and quality ingredients."
    },
    {
      id: "local-flavor",
      titleId: "Rasa lokal yang familiar",
      titleEn: "Familiar local flavor",
      descriptionId: "Profil rasa dibuat dekat dengan keseharian, tetap punya karakter coffee shop premium.",
      descriptionEn: "Flavor profiles stay close to daily rituals while keeping a premium coffee character."
    },
    {
      id: "slow-or-go",
      titleId: "Santai atau dibawa pergi",
      titleEn: "Slow down or take away",
      descriptionId: "Cocok untuk jeda sore, meeting singkat, atau teman perjalanan.",
      descriptionEn: "Made for evening pauses, short meetings, or a companion on the road."
    },
    {
      id: "daily-favorites",
      titleId: "Menu favorit harian",
      titleEn: "Everyday favorites",
      descriptionId: "Signature dan classic drink yang mudah dipilih tanpa terasa biasa saja.",
      descriptionEn: "Signature and classic drinks that are easy to choose without feeling ordinary."
    }
  ];
}
