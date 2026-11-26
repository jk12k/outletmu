import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoffeeLandingPage } from "@/components/coffee/coffee-landing-page";
import { getCoffeeLandingData } from "@/lib/coffee/coffee-data";

type CoffeeOutletPageProps = {
  params: Promise<{ outletSlug: string }>;
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: CoffeeOutletPageProps): Promise<Metadata> {
  const { outletSlug } = await params;
  const data = await getCoffeeLandingData(outletSlug);

  if (!data) {
    return {
      title: "Coffee Shop Not Found"
    };
  }

  const title = `${data.outlet.name} — Coffee Shop`;
  const description = `Landing page resmi ${data.outlet.name}. Lihat menu favorit, jam buka, lokasi, dan hubungi via WhatsApp.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website"
    }
  };
}

export default async function CoffeeOutletPage({ params }: CoffeeOutletPageProps) {
  const { outletSlug } = await params;
  const data = await getCoffeeLandingData(outletSlug);

  if (!data) notFound();

  return <CoffeeLandingPage data={data} />;
}
