import { formatCoffeePrice } from "@/lib/coffee/coffee-format";
import type { CoffeeProduct } from "@/types/coffee";

type CoffeeProductCardProps = {
  product: CoffeeProduct;
  index: number;
};

export function CoffeeProductCard({ product, index }: CoffeeProductCardProps) {
  const backgroundImage = product.imageUrl
    ? `linear-gradient(180deg, rgba(27,17,12,0.08), rgba(27,17,12,0.56)), url("${product.imageUrl.replace(/"/g, "%22")}")`
    : getFallbackProductBackground(index);

  return (
    <article className="group overflow-hidden rounded-2xl border border-[#f1d19a]/16 bg-[#fff7e8]/8 shadow-[0_22px_60px_rgba(0,0,0,0.22)] transition duration-300 hover:-translate-y-1 hover:border-[#f1d19a]/34 hover:bg-[#fff7e8]/11">
      <div
        className="relative aspect-[4/3] bg-cover bg-center"
        style={{
          backgroundImage
        }}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,247,232,0.3),transparent_18rem)]" />
        <div className="absolute left-4 top-4 rounded-full border border-[#fff7e8]/16 bg-[#1b110c]/70 px-3 py-1 text-xs font-bold text-[#f1d19a] backdrop-blur">
          {product.category}
        </div>
      </div>
      <div className="p-5">
        <h3 className="text-xl font-black leading-tight tracking-normal text-[#fff7e8]">{product.name}</h3>
        {product.description ? <p className="mt-3 min-h-[3.5rem] text-sm leading-6 text-[#efe0c3]/70">{product.description}</p> : null}
        <p className="mt-5 text-lg font-black text-[#f1d19a]">{formatCoffeePrice(product.price)}</p>
      </div>
    </article>
  );
}

function getFallbackProductBackground(index: number) {
  const gradients = [
    "radial-gradient(circle at 28% 18%, rgba(241,209,154,0.55), transparent 13rem), linear-gradient(145deg, #3b2417, #130c08 68%)",
    "radial-gradient(circle at 72% 22%, rgba(142,161,125,0.5), transparent 12rem), linear-gradient(145deg, #2d2117, #5b351d)",
    "radial-gradient(circle at 32% 20%, rgba(255,247,232,0.48), transparent 12rem), linear-gradient(145deg, #7a5128, #21150f)",
    "radial-gradient(circle at 78% 24%, rgba(241,209,154,0.44), transparent 12rem), linear-gradient(145deg, #1b110c, #384126)"
  ];

  return gradients[index % gradients.length];
}
