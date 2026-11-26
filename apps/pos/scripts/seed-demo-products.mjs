import fs from "node:fs";
import path from "node:path";
import { PrismaClient, ProductAvailability } from "@prisma/client";

loadEnvFile(".env");
loadEnvFile(".env.local");

const prisma = new PrismaClient();

const productImageData = JSON.parse(fs.readFileSync(path.join(process.cwd(), "src/data/product-images.json"), "utf8"));

const categorySeed = [
  { key: "kopi", name: "Kopi", slug: "kopi", description: "Espresso, kopi hitam, dan kopi susu.", sortOrder: 1 },
  { key: "nonCoffee", name: "Non Coffee", slug: "non-coffee", description: "Minuman non-kopi favorit.", sortOrder: 2 },
  { key: "snack", name: "Snack", slug: "snack", description: "Camilan pendamping minuman.", sortOrder: 3 },
  { key: "makanan", name: "Makanan", slug: "makanan", description: "Menu makanan utama.", sortOrder: 4 }
];

const productSeed = [
  {
    categoryKey: "kopi",
    name: "Americano Hot",
    sku: "COF-AMR-HOT",
    price: 22000,
    compareAtPrice: 49999,
    cost: 8000,
    stock: 40,
    lowStockThreshold: 8,
    badges: ["New", "Promo"]
  },
  {
    categoryKey: "kopi",
    name: "Iced Americano",
    sku: "COF-ICE-AMR",
    price: 24000,
    compareAtPrice: null,
    cost: 8000,
    stock: 40,
    lowStockThreshold: 8,
    badges: ["Best Seller"]
  },
  {
    categoryKey: "kopi",
    name: "Cappuccino",
    sku: "COF-CAP-REG",
    price: 28000,
    compareAtPrice: null,
    cost: 11000,
    stock: 35,
    lowStockThreshold: 8,
    badges: []
  },
  {
    categoryKey: "kopi",
    name: "Cafe Latte",
    sku: "COF-LAT-REG",
    price: 30000,
    compareAtPrice: null,
    cost: 12000,
    stock: 35,
    lowStockThreshold: 8,
    badges: []
  },
  {
    categoryKey: "kopi",
    name: "Kopi Susu Senja",
    sku: "COF-SENJA-SUSU",
    price: 24000,
    compareAtPrice: 30000,
    cost: 9000,
    stock: 45,
    lowStockThreshold: 10,
    badges: ["Promo"]
  },
  {
    categoryKey: "nonCoffee",
    name: "Lemon Tea",
    sku: "NCO-LEM-TEA",
    price: 20000,
    compareAtPrice: null,
    cost: 7000,
    stock: 50,
    lowStockThreshold: 10,
    badges: []
  },
  {
    categoryKey: "nonCoffee",
    name: "Matcha Latte",
    sku: "NCO-MAT-LAT",
    price: 32000,
    compareAtPrice: null,
    cost: 13000,
    stock: 30,
    lowStockThreshold: 8,
    badges: []
  },
  {
    categoryKey: "nonCoffee",
    name: "Chocolate Ice",
    sku: "NCO-CHO-ICE",
    price: 28000,
    compareAtPrice: null,
    cost: 11000,
    stock: 30,
    lowStockThreshold: 8,
    badges: []
  },
  {
    categoryKey: "nonCoffee",
    name: "Lychee Tea",
    sku: "NCO-LYC-TEA",
    price: 24000,
    compareAtPrice: null,
    cost: 8500,
    stock: 40,
    lowStockThreshold: 8,
    badges: []
  },
  {
    categoryKey: "snack",
    name: "French Fries",
    sku: "SNK-FRF-REG",
    price: 25000,
    compareAtPrice: null,
    cost: 10000,
    stock: 30,
    lowStockThreshold: 6,
    badges: []
  },
  {
    categoryKey: "snack",
    name: "Chicken Wings",
    sku: "SNK-CHW-BBQ",
    price: 35000,
    compareAtPrice: null,
    cost: 17000,
    stock: 25,
    lowStockThreshold: 5,
    badges: []
  },
  {
    categoryKey: "snack",
    name: "Onion Ring",
    sku: "SNK-ONR-REG",
    price: 23000,
    compareAtPrice: null,
    cost: 9000,
    stock: 25,
    lowStockThreshold: 5,
    badges: []
  },
  {
    categoryKey: "makanan",
    name: "Rice Bowl Chicken Katsu",
    sku: "FOO-RBO-KTS",
    price: 42000,
    compareAtPrice: null,
    cost: 22000,
    stock: 25,
    lowStockThreshold: 5,
    badges: []
  },
  {
    categoryKey: "makanan",
    name: "Nasi Goreng Senja",
    sku: "FOO-NGR-SENJA",
    price: 38000,
    compareAtPrice: null,
    cost: 18000,
    stock: 25,
    lowStockThreshold: 5,
    badges: []
  },
  {
    categoryKey: "makanan",
    name: "Mie Goreng Spesial",
    sku: "FOO-MGR-SPC",
    price: 36000,
    compareAtPrice: null,
    cost: 17000,
    stock: 25,
    lowStockThreshold: 5,
    badges: []
  }
];

async function main() {
  const outlet = await findTargetOutlet();
  if (!outlet) {
    throw new Error("Tidak ada outlet yang tersedia. Buat outlet Kopi Senja terlebih dahulu sebelum menjalankan script ini.");
  }

  const categories = await upsertCategories(outlet.id);
  const products = await upsertProducts(outlet.id, categories);

  console.log(`Outlet: ${outlet.name} (${outlet.slug})`);
  console.log(`Kategori dibuat/dipakai: ${Object.values(categories).map((category) => category.name).join(", ")}`);
  console.log(`Produk berhasil di-upsert: ${products.length}`);
  for (const product of products) {
    console.log(`- ${product.status}: ${product.sku} | ${product.name} | ${product.categoryName} | Rp ${product.price.toLocaleString("id-ID")} | stok ${product.stock}`);
  }
}

async function findTargetOutlet() {
  const outlets = await prisma.outlet.findMany({
    select: { id: true, name: true, slug: true },
    orderBy: [{ slug: "asc" }, { name: "asc" }]
  });

  return (
    outlets.find((outlet) => outlet.slug === "kopi-senja") ??
    outlets.find((outlet) => outlet.name.toLowerCase() === "kopi senja") ??
    outlets.find((outlet) => outlet.slug.includes("kopi-senja") || outlet.name.toLowerCase().includes("kopi senja")) ??
    outlets[0] ??
    null
  );
}

async function upsertCategories(outletId) {
  const categories = {};

  for (const category of categorySeed) {
    categories[category.key] = await prisma.category.upsert({
      where: { outletId_slug: { outletId, slug: category.slug } },
      update: {
        name: category.name,
        description: category.description,
        sortOrder: category.sortOrder,
        isActive: true
      },
      create: {
        outletId,
        name: category.name,
        slug: category.slug,
        description: category.description,
        sortOrder: category.sortOrder,
        isActive: true
      }
    });
  }

  return categories;
}

async function upsertProducts(outletId, categories) {
  const products = [];

  for (const product of productSeed) {
    const category = categories[product.categoryKey];
    if (!category) throw new Error(`Kategori tidak ditemukan untuk produk ${product.sku}`);

    const existingProduct = await prisma.product.findUnique({
      where: { outletId_sku: { outletId, sku: product.sku } },
      select: { id: true }
    });

    const savedProduct = await prisma.product.upsert({
      where: { outletId_sku: { outletId, sku: product.sku } },
      update: {
        categoryId: category.id,
        name: product.name,
        description: `${product.name} pilihan favorit Kopi Senja.`,
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        cost: product.cost,
        image: getStableProductImageForSku(product.sku),
        badges: product.badges,
        availability: ProductAvailability.AVAILABLE,
        stock: product.stock,
        lowStockThreshold: product.lowStockThreshold,
        isActive: true
      },
      create: {
        outletId,
        categoryId: category.id,
        sku: product.sku,
        name: product.name,
        description: `${product.name} pilihan favorit Kopi Senja.`,
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        cost: product.cost,
        image: getStableProductImageForSku(product.sku),
        badges: product.badges,
        availability: ProductAvailability.AVAILABLE,
        stock: product.stock,
        lowStockThreshold: product.lowStockThreshold,
        isActive: true
      },
      select: {
        sku: true,
        name: true,
        price: true,
        stock: true
      }
    });

    products.push({
      ...savedProduct,
      categoryName: category.name,
      status: existingProduct ? "updated" : "created"
    });
  }

  return products;
}

function getStableProductImageForSku(sku) {
  return productImageData.skuImages[sku] ?? productImageData.defaultPlaceholder;
}

function loadEnvFile(filename) {
  const filePath = path.join(process.cwd(), filename);
  if (!fs.existsSync(filePath)) return;

  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;

    const separatorIndex = trimmed.indexOf("=");
    const key = trimmed.slice(0, separatorIndex).trim();
    const rawValue = trimmed.slice(separatorIndex + 1).trim();
    if (!key || process.env[key] !== undefined) continue;

    process.env[key] = stripEnvQuotes(rawValue);
  }
}

function stripEnvQuotes(value) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
