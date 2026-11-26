import { Plan, PrismaClient, ProductAvailability, Role, SubscriptionStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";

const prisma = new PrismaClient();
const PRODUCT_IMAGE_DATA = JSON.parse(fs.readFileSync(new URL("../src/data/product-images.json", import.meta.url), "utf8"));

const DEMO_OUTLET_SLUG = "kopi-senja";
const DEMO_ADMIN_EMAIL = "owner@outletmu.store";
const DEMO_ADMIN_PASSWORD = "Jackgm12";
const DEMO_ADMIN_WHATSAPP = "6281291960227";
const QR_TEST_TOKEN = "K7F9A2P9";

const OLD_DEMO_USER_EMAILS = [
  "admin@tokomu.test",
  "owner@outletmu.test",
  "manager@outletmu.test",
  "kasir@outletmu.test",
  "kitchen@outletmu.test",
  "staff@outletmu.test",
  "admin@outletmu.test",
  "ap648616@gmail.com",
  "ap64861237@gmail.com"
];

const CATEGORIES = [
  ["kopi", "Kopi", "kopi", "Espresso dan kopi susu", 1],
  ["nonCoffee", "Non Coffee", "non-coffee", "Minuman non-kopi", 2],
  ["snack", "Snack", "snack", "Camilan ringan", 3],
  ["makanan", "Makanan", "makanan", "Menu makanan utama", 4]
];

const PRODUCTS = [
  ["COF-AMR-HOT", "Americano Hot", "kopi", 22000, 7000],
  ["COF-AMR-ICE", "Americano Ice", "kopi", 24000, 8000],
  ["COF-CAP-REG", "Cappuccino", "kopi", 28000, 11000],
  ["COF-LAT-REG", "Cafe Latte", "kopi", 30000, 12000],
  ["COF-SENJA-SUSU", "Kopi Susu Senja", "kopi", 24000, 9000, 30000, ["Promo", "Signature"]],
  ["NCO-MAT-LAT", "Matcha Latte", "nonCoffee", 32000, 12000],
  ["NCO-CHO-ICE", "Chocolate Ice", "nonCoffee", 28000, 11000],
  ["NCO-LEM-TEA", "Lemon Tea", "nonCoffee", 20000, 6000],
  ["NCO-LYC-TEA", "Lychee Tea", "nonCoffee", 24000, 8500],
  ["SNK-FRF-REG", "French Fries", "snack", 25000, 10000, 30000, ["Promo"]],
  ["SNK-CHW-BBQ", "Chicken Wings", "snack", 35000, 17000],
  ["SNK-ONR-REG", "Onion Ring", "snack", 23000, 9000],
  ["FOO-RBO-KTS", "Rice Bowl Chicken Katsu", "makanan", 42000, 21000],
  ["FOO-NGR-SENJA", "Nasi Goreng Senja", "makanan", 38000, 18000],
  ["FOO-MGR-SPC", "Mie Goreng Spesial", "makanan", 36000, 17000]
];

async function main() {
  const outlet = await seedOutlet();

  await cleanDemoOutlet(outlet.id);

  const admin = await seedAdmin(outlet.id);
  const categories = await seedCategories(outlet.id);
  const products = await seedProducts(outlet.id, categories);
  const table = await seedTable(outlet.id);
  await seedSubscription(outlet.id);

  console.log(`Seeded admin: ${admin.email}`);
  console.log(`Seeded categories: ${Object.keys(categories).length}`);
  console.log(`Seeded products: ${products.length}`);
  console.log(`Seeded table token: ${table.token}`);
  console.log("Seed complete");
}

async function seedOutlet() {
  return prisma.outlet.upsert({
    where: { slug: DEMO_OUTLET_SLUG },
    update: {
      name: "Kopi Senja",
      brandName: "Tokomu",
      type: "cafe",
      address: "Jl. Demo No. 1",
      city: "Bandung",
      whatsapp: "6281291960227",
      phone: "+62 812-9196-0227",
      isOpen: true,
      openHours: "08.00 - 22.00",
      timezone: "Asia/Jakarta",
      averagePrepTimeMinutes: 15,
      taxRate: 10,
      serviceRate: 0,
      qrisEnabled: true,
      receiptPaperSize: "58mm",
      receiptAutoPrint: false,
      attendanceClockInTime: "08:00",
      attendanceClockOutTime: "17:00",
      attendanceLateToleranceMinutes: 10
    },
    create: {
      slug: DEMO_OUTLET_SLUG,
      name: "Kopi Senja",
      brandName: "Tokomu",
      type: "cafe",
      address: "Jl. Demo No. 1",
      city: "Bandung",
      whatsapp: "6281291960227",
      phone: "+62 812-9196-0227",
      isOpen: true,
      openHours: "08.00 - 22.00",
      timezone: "Asia/Jakarta",
      averagePrepTimeMinutes: 15,
      taxRate: 10,
      serviceRate: 0,
      qrisEnabled: true,
      receiptPaperSize: "58mm",
      receiptAutoPrint: false,
      attendanceClockInTime: "08:00",
      attendanceClockOutTime: "17:00",
      attendanceLateToleranceMinutes: 10
    }
  });
}

async function cleanDemoOutlet(outletId) {
  await prisma.$transaction([
    prisma.transaction.deleteMany({ where: { outletId } }),
    prisma.order.deleteMany({ where: { outletId } }),
    prisma.attendanceLog.deleteMany({ where: { outletId } }),
    prisma.customerMemberBalanceLedger.deleteMany({ where: { outletId } }),
    prisma.topUpTransaction.deleteMany({ where: { outletId } }),
    prisma.customerMember.deleteMany({ where: { outletId } }),
    prisma.customerEmailOtp.deleteMany({ where: { outletId } }),
    prisma.stockLog.deleteMany({ where: { outletId } }),
    prisma.auditLog.deleteMany({ where: { outletId } }),
    prisma.menuSession.deleteMany({ where: { outletId } }),
    prisma.product.deleteMany({ where: { outletId } }),
    prisma.category.deleteMany({ where: { outletId } }),
    prisma.outletTable.deleteMany({ where: { outletId } }),
    prisma.outletMember.deleteMany({ where: { outletId } })
  ]);

  await prisma.user.deleteMany({
    where: {
      email: { in: OLD_DEMO_USER_EMAILS }
    }
  });

  await prisma.user.deleteMany({
    where: { email: { in: OLD_DEMO_USER_EMAILS } }
  });
}

async function seedAdmin(outletId) {
  const passwordHash = await bcrypt.hash(DEMO_ADMIN_PASSWORD, 12);

  const admin = await prisma.user.upsert({
    where: { email: DEMO_ADMIN_EMAIL },
    update: {
      name: "Admin Tokomu",
      passwordHash,
      role: Role.ADMIN,
      isActive: true,
      isSystemAdmin: true,
      twoFactorEnabled: false,
      twoFactorRequired: false,
      twoFactorSecret: null,
      twoFactorConfirmedAt: null
    },
    create: {
      email: DEMO_ADMIN_EMAIL,
      name: "Admin Tokomu",
      passwordHash,
      role: Role.ADMIN,
      isActive: true,
      isSystemAdmin: true,
      twoFactorEnabled: false,
      twoFactorRequired: false
    }
  });

  await prisma.twoFactorRecoveryCode.deleteMany({
    where: { userId: admin.id }
  });

  await prisma.outletMember.upsert({
    where: { outletId_userId: { outletId, userId: admin.id } },
    update: {
      role: Role.ADMIN,
      isActive: true,
      whatsappPhone: DEMO_ADMIN_WHATSAPP,
      faceDescriptor: null,
      faceRegisteredAt: null,
      faceUpdatedAt: null
    },
    create: {
      outletId,
      userId: admin.id,
      role: Role.ADMIN,
      isActive: true,
      whatsappPhone: DEMO_ADMIN_WHATSAPP
    }
  });

  return admin;
}

async function seedCategories(outletId) {
  const categories = {};

  for (const [key, name, slug, description, sortOrder] of CATEGORIES) {
    categories[key] = await prisma.category.upsert({
      where: { outletId_slug: { outletId, slug } },
      update: {
        name,
        description,
        sortOrder,
        isActive: true
      },
      create: {
        outletId,
        name,
        slug,
        description,
        sortOrder,
        isActive: true
      }
    });
  }

  return categories;
}

async function seedProducts(outletId, categories) {
  const products = [];

  for (const [sku, name, categoryKey, price, cost, compareAtPrice = null, badges = []] of PRODUCTS) {
    const image = getStableProductImageForSku(sku);
    products.push(
      await prisma.product.upsert({
        where: { outletId_sku: { outletId, sku } },
        update: {
          categoryId: categories[categoryKey].id,
          name,
          description: `${name} untuk katalog awal Tokomu.`,
          price,
          compareAtPrice,
          cost,
          image,
          badges,
          availability: ProductAvailability.AVAILABLE,
          stock: 20,
          lowStockThreshold: 5,
          isActive: true
        },
        create: {
          outletId,
          categoryId: categories[categoryKey].id,
          sku,
          name,
          description: `${name} untuk katalog awal Tokomu.`,
          price,
          compareAtPrice,
          cost,
          image,
          badges,
          availability: ProductAvailability.AVAILABLE,
          stock: 20,
          lowStockThreshold: 5,
          isActive: true
        }
      })
    );
  }

  return products;
}

function getStableProductImageForSku(sku) {
  return PRODUCT_IMAGE_DATA.skuImages[sku] ?? PRODUCT_IMAGE_DATA.defaultPlaceholder;
}

async function seedTable(outletId) {
  return prisma.outletTable.upsert({
    where: { outletId_number: { outletId, number: "01" } },
    update: {
      name: "Meja 01",
      token: QR_TEST_TOKEN,
      capacity: 2,
      area: "Indoor",
      isActive: true
    },
    create: {
      outletId,
      number: "01",
      name: "Meja 01",
      token: QR_TEST_TOKEN,
      capacity: 2,
      area: "Indoor",
      isActive: true
    }
  });
}

async function seedSubscription(outletId) {
  const features = ["POS Kasir", "QR Table", "Inventory", "Reports", "Staff Role"];
  const renewalDate = new Date();
  renewalDate.setDate(renewalDate.getDate() + 30);
  renewalDate.setHours(0, 0, 0, 0);

  await prisma.subscription.upsert({
    where: { outletId },
    update: {
      currentPlan: Plan.POS_BASIC,
      status: SubscriptionStatus.ACTIVE,
      renewalDate,
      outletActiveCount: 1,
      addOns: [],
      features
    },
    create: {
      outletId,
      currentPlan: Plan.POS_BASIC,
      status: SubscriptionStatus.ACTIVE,
      renewalDate,
      outletActiveCount: 1,
      addOns: [],
      features
    }
  });
}

main()
  .catch((error) => {
    console.error("Seed failed.");
    if (process.env.NODE_ENV !== "production") {
      console.error(error);
    }
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
