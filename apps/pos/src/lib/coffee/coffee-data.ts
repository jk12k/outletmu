import "server-only";

import { ProductAvailability } from "@prisma/client";
import {
  COFFEE_DEFAULT_ADDRESS,
  COFFEE_DEFAULT_OPENING_HOURS,
  getCoffeeExperienceItems,
  getCoffeeGalleryFallback,
  getCoffeeTestimonialsFallback,
  getOutletFallback,
  getProductFallbacks
} from "@/lib/coffee/coffee-fallbacks";
import { createCoffeePublicId, formatCoffeeOpeningHours, safeText } from "@/lib/coffee/coffee-format";
import { normalizeWhatsAppPhone } from "@/lib/coffee/coffee-whatsapp";
import { resolveProductImage } from "@/lib/product-image";
import { prisma } from "@/lib/prisma";
import type { CoffeeLandingData, CoffeeOutlet, CoffeeProduct } from "@/types/coffee";

type CoffeeOutletRecord = {
  slug: string;
  name: string;
  logoUrl: string | null;
  address: string;
  city: string;
  whatsapp: string | null;
  phone: string | null;
  openHours: string;
};

type CoffeeProductRecord = {
  name: string;
  description: string;
  price: number;
  image: string | null;
  category: {
    name: string;
  };
};

export async function getCoffeeLandingData(outletSlug: string): Promise<CoffeeLandingData | null> {
  const outlet = await prisma.outlet.findUnique({
    where: { slug: outletSlug },
    select: {
      id: true,
      slug: true,
      name: true,
      logoUrl: true,
      address: true,
      city: true,
      whatsapp: true,
      phone: true,
      openHours: true
    }
  });

  if (!outlet) return null;

  const dbProducts = await prisma.product.findMany({
    where: {
      outletId: outlet.id,
      isActive: true,
      availability: ProductAvailability.AVAILABLE,
      category: {
        isActive: true
      }
    },
    select: {
      name: true,
      description: true,
      price: true,
      image: true,
      category: {
        select: {
          name: true
        }
      }
    },
    orderBy: [{ createdAt: "desc" }, { name: "asc" }],
    take: 8
  });

  const products = dbProducts.map(mapProductToCoffeeProduct);
  const visibleProducts = products.length > 0 ? products : getProductFallbacks();
  const productImages = visibleProducts.map((product) => product.imageUrl).filter((imageUrl): imageUrl is string => Boolean(imageUrl));

  return {
    outlet: mapOutletToCoffeeOutlet(outlet),
    products: visibleProducts,
    gallery: getCoffeeGalleryFallback(outlet.name, productImages),
    testimonials: getCoffeeTestimonialsFallback(),
    experiences: getCoffeeExperienceItems()
  };
}

function mapOutletToCoffeeOutlet(outlet: CoffeeOutletRecord): CoffeeOutlet {
  const fallback = getOutletFallback(outlet.slug, outlet.name);
  const phone = outlet.whatsapp || outlet.phone || fallback.whatsappPhone;
  const addressParts = [safeText(outlet.address, ""), safeText(outlet.city, "")]
    .filter(Boolean)
    .filter((part, index, parts) => parts.findIndex((candidate) => candidate.toLowerCase() === part.toLowerCase()) === index);

  return {
    name: safeText(outlet.name, fallback.name),
    slug: outlet.slug,
    logoUrl: outlet.logoUrl,
    taglineId: fallback.taglineId,
    taglineEn: fallback.taglineEn,
    descriptionId: fallback.descriptionId,
    descriptionEn: fallback.descriptionEn,
    address: addressParts.length > 0 ? addressParts.join(", ") : COFFEE_DEFAULT_ADDRESS,
    city: safeText(outlet.city, fallback.city),
    openingHours: formatCoffeeOpeningHours(outlet.openHours, COFFEE_DEFAULT_OPENING_HOURS),
    whatsappPhone: normalizeWhatsAppPhone(phone)
  };
}

function mapProductToCoffeeProduct(product: CoffeeProductRecord, index: number): CoffeeProduct {
  return {
    id: createCoffeePublicId(`${product.category.name}-${product.name}`, index),
    name: safeText(product.name, "Signature Coffee"),
    category: safeText(product.category.name, "Signature"),
    price: product.price,
    description: safeText(product.description, "Signature drink pilihan untuk rutinitas harian."),
    imageUrl: resolveProductImage({
      image: product.image,
      categoryName: product.category.name,
      name: product.name
    })
  };
}
