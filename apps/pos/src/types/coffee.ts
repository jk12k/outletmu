export type CoffeeLanguage = "id" | "en";

export type CoffeeOutlet = {
  name: string;
  slug: string;
  logoUrl: string | null;
  taglineId: string;
  taglineEn: string;
  descriptionId: string;
  descriptionEn: string;
  address: string;
  city: string;
  openingHours: string;
  whatsappPhone: string;
};

export type CoffeeProduct = {
  id: string;
  name: string;
  category: string;
  price: number;
  description: string | null;
  imageUrl: string | null;
};

export type CoffeeGalleryItem = {
  id: string;
  titleId: string;
  titleEn: string;
  captionId: string;
  captionEn: string;
  imageUrl: string | null;
  tone: "espresso" | "cream" | "amber" | "olive" | "charcoal";
};

export type CoffeeTestimonial = {
  id: string;
  quoteId: string;
  quoteEn: string;
  name: string;
  labelId: string;
  labelEn: string;
};

export type CoffeeExperienceItem = {
  id: string;
  titleId: string;
  titleEn: string;
  descriptionId: string;
  descriptionEn: string;
};

export type CoffeeLandingData = {
  outlet: CoffeeOutlet;
  products: CoffeeProduct[];
  gallery: CoffeeGalleryItem[];
  testimonials: CoffeeTestimonial[];
  experiences: CoffeeExperienceItem[];
};

export type CoffeeCopy = {
  navHome: string;
  navStory: string;
  navMenu: string;
  navGallery: string;
  navLocation: string;
  whatsapp: string;
  heroEyebrow: string;
  heroSecondaryCta: string;
  storyEyebrow: string;
  storyTitle: string;
  menuEyebrow: string;
  menuTitle: string;
  menuDescription: string;
  experienceEyebrow: string;
  experienceTitle: string;
  promoEyebrow: string;
  promoTitle: string;
  promoDescription: string;
  galleryEyebrow: string;
  galleryTitle: string;
  testimonialEyebrow: string;
  testimonialTitle: string;
  testimonialDisclaimer: string;
  locationEyebrow: string;
  locationTitle: string;
  addressLabel: string;
  hoursLabel: string;
  contactLabel: string;
  finalCtaLabel: string;
  poweredBy: string;
};
