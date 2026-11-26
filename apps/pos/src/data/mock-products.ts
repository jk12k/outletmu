import type { Category, Product, ProductOption } from "@/types/outletmu";
import { getStableProductImageBySku } from "@/lib/product-image";

const temperatureHotIced: ProductOption = {
  id: "temperature",
  name: "Temperature",
  required: true,
  type: "single",
  values: [
    { id: "hot", name: "Hot", priceDelta: 0, available: true },
    { id: "iced", name: "Iced", priceDelta: 0, available: true }
  ]
};

const temperatureIcedOnly: ProductOption = {
  id: "temperature",
  name: "Temperature",
  required: true,
  type: "single",
  values: [
    { id: "iced", name: "Iced", priceDelta: 0, available: true }
  ]
};

const temperatureHotOnly: ProductOption = {
  id: "temperature",
  name: "Temperature",
  required: true,
  type: "single",
  values: [
    { id: "hot", name: "Hot", priceDelta: 0, available: true }
  ]
};

const sugarOption: ProductOption = {
  id: "sugar",
  name: "Sugar level",
  required: true,
  type: "single",
  values: [
    { id: "normal-sugar", name: "Normal", priceDelta: 0, available: true },
    { id: "less-sugar", name: "Less Sugar", priceDelta: 0, available: true },
    { id: "no-sugar", name: "No Sugar", priceDelta: 0, available: true },
    { id: "extra-sweet", name: "Extra Sweet", priceDelta: 0, available: true }
  ]
};

const iceOption: ProductOption = {
  id: "ice",
  name: "Ice level",
  required: true,
  type: "single",
  appliesWhen: {
    optionId: "temperature",
    valueId: "iced"
  },
  values: [
    { id: "normal-ice", name: "Normal Ice", priceDelta: 0, available: true },
    { id: "less-ice", name: "Less Ice", priceDelta: 0, available: true },
    { id: "no-ice", name: "No Ice", priceDelta: 0, available: true }
  ]
};

const milkOption: ProductOption = {
  id: "milk",
  name: "Milk option",
  required: true,
  type: "single",
  values: [
    { id: "fresh-milk", name: "Fresh Milk", priceDelta: 0, available: true },
    { id: "oat-milk", name: "Oat Milk", priceDelta: 6000, available: true },
    { id: "no-milk", name: "No Milk", priceDelta: 0, available: true },
    { id: "extra-milk", name: "Extra Milk", priceDelta: 4000, available: true }
  ]
};

const coffeeAddOns: ProductOption = {
  id: "addons",
  name: "Add-ons",
  required: false,
  type: "multiple",
  values: [
    { id: "extra-shot", name: "Extra Shot", priceDelta: 5000, available: true },
    { id: "caramel", name: "Caramel", priceDelta: 5000, available: true },
    { id: "cream", name: "Cream", priceDelta: 4000, available: true }
  ]
};

const americanoAddOns: ProductOption = {
  id: "addons",
  name: "Add-ons",
  required: false,
  type: "multiple",
  values: [
    { id: "extra-shot", name: "Extra Shot", priceDelta: 5000, available: true }
  ]
};

const riceBowlOptions: ProductOption[] = [
  {
    id: "spice",
    name: "Spice level",
    required: true,
    type: "single",
    values: [
      { id: "normal-spice", name: "Normal", priceDelta: 0, available: true },
      { id: "spicy", name: "Spicy", priceDelta: 0, available: true },
      { id: "extra-spicy", name: "Extra Spicy", priceDelta: 0, available: true }
    ]
  },
  {
    id: "rice",
    name: "Rice",
    required: true,
    type: "single",
    values: [
      { id: "normal-rice", name: "Normal", priceDelta: 0, available: true },
      { id: "less-rice", name: "Less Rice", priceDelta: 0, available: true },
      { id: "extra-rice", name: "Extra Rice", priceDelta: 5000, available: true }
    ]
  }
];

export const mockCategories: Category[] = [
  {
    id: "cat-coffee-milk",
    name: "Kopi Susu",
    slug: "coffee-milk",
    description: "Kopi susu signature dan espresso milk",
    sortOrder: 1
  },
  {
    id: "cat-black-coffee",
    name: "Kopi Hitam",
    slug: "black-coffee",
    description: "Americano dan manual brew",
    sortOrder: 2
  },
  {
    id: "cat-tea",
    name: "Non Coffee",
    slug: "tea-fresh",
    description: "Teh, mocktail, dan minuman segar",
    sortOrder: 3
  },
  {
    id: "cat-main",
    name: "Makanan",
    slug: "main-course",
    description: "Menu makan siang dan malam",
    sortOrder: 4
  },
  {
    id: "cat-dessert",
    name: "Dessert",
    slug: "dessert",
    description: "Pastry dan hidangan manis",
    sortOrder: 5
  },
  {
    id: "cat-bundle",
    name: "Paket",
    slug: "bundle",
    description: "Paket hemat untuk meja",
    sortOrder: 6
  }
];

export const mockProducts: Product[] = [
  {
    id: "prd-001",
    outletId: "outlet-001",
    categoryId: "cat-coffee-milk",
    name: "Kopi Susu Senja",
    description: "Espresso house blend, susu oat, gula aren smoked, dan foam tipis.",
    price: 38000,
    cost: 16500,
    image: getStableProductImageBySku("COF-SGN-LAT"),
    badges: ["best-seller", "signature"],
    availability: "available",
    stock: 44,
    lowStockThreshold: 10,
    sku: "COF-SGN-LAT",
    options: [temperatureHotIced, milkOption, sugarOption, iceOption, coffeeAddOns]
  },
  {
    id: "prd-002",
    outletId: "outlet-001",
    categoryId: "cat-black-coffee",
    name: "Iced Americano",
    description: "Double shot arabica puntang, mineral ice, finish clean dan bright.",
    price: 32000,
    cost: 12000,
    image: getStableProductImageBySku("COF-ICE-AMR"),
    badges: ["best-seller"],
    availability: "available",
    stock: 36,
    lowStockThreshold: 10,
    sku: "COF-ICE-AMR",
    options: [temperatureIcedOnly, sugarOption, iceOption, americanoAddOns]
  },
  {
    id: "prd-003",
    outletId: "outlet-001",
    categoryId: "cat-black-coffee",
    name: "Manual Brew Flores",
    description: "Single origin Flores Bajawa, notes cacao, orange peel, dan brown sugar.",
    price: 45000,
    cost: 21000,
    image: getStableProductImageBySku("COF-MNL-FLR"),
    badges: ["new"],
    availability: "available",
    stock: 8,
    lowStockThreshold: 10,
    sku: "COF-MNL-FLR",
    options: [temperatureHotOnly]
  },
  {
    id: "prd-004",
    outletId: "outlet-001",
    categoryId: "cat-tea",
    name: "Lychee Tea",
    description: "Cold brew earl grey, puree leci, lemon, dan basil seed.",
    price: 35000,
    cost: 14500,
    image: getStableProductImageBySku("TEA-LYC-EG"),
    badges: ["new"],
    availability: "available",
    stock: 28,
    lowStockThreshold: 10,
    sku: "TEA-LYC-EG",
    options: [temperatureIcedOnly, sugarOption, iceOption]
  },
  {
    id: "prd-005",
    outletId: "outlet-001",
    categoryId: "cat-tea",
    name: "Mango Sparkling Tea",
    description: "Jasmine tea, mango puree, soda, dan lime zest.",
    price: 37000,
    compareAtPrice: 45000,
    cost: 15500,
    image: getStableProductImageBySku("TEA-MNG-SPK"),
    badges: ["promo"],
    availability: "sold-out",
    stock: 0,
    lowStockThreshold: 8,
    sku: "TEA-MNG-SPK",
    options: [temperatureIcedOnly, sugarOption, iceOption]
  },
  {
    id: "prd-006",
    outletId: "outlet-001",
    categoryId: "cat-main",
    name: "Chicken Mentai Rice",
    description: "Butter rice, ayam panggang, mentai sauce, nori, dan telur onsen.",
    price: 68000,
    cost: 33000,
    image: getStableProductImageBySku("MAIN-TRF-CHK"),
    badges: ["best-seller"],
    availability: "available",
    stock: 19,
    lowStockThreshold: 7,
    sku: "MAIN-TRF-CHK",
    options: riceBowlOptions
  },
  {
    id: "prd-007",
    outletId: "outlet-001",
    categoryId: "cat-main",
    name: "Smoked Beef Carbonara",
    description: "Spaghetti creamy, smoked beef premium, parmesan, dan black pepper.",
    price: 72000,
    cost: 36000,
    image: getStableProductImageBySku("MAIN-BEF-CBN"),
    badges: ["signature"],
    availability: "available",
    stock: 16,
    lowStockThreshold: 6,
    sku: "MAIN-BEF-CBN"
  },
  {
    id: "prd-008",
    outletId: "outlet-001",
    categoryId: "cat-dessert",
    name: "Basque Burnt Cheesecake",
    description: "Cheesecake lembut dengan salted caramel cream dan sea salt.",
    price: 49000,
    cost: 23500,
    image: getStableProductImageBySku("DST-BSQ-CHK"),
    badges: ["best-seller"],
    availability: "available",
    stock: 11,
    lowStockThreshold: 8,
    sku: "DST-BSQ-CHK"
  },
  {
    id: "prd-009",
    outletId: "outlet-001",
    categoryId: "cat-dessert",
    name: "Butter Croissant",
    description: "Butter croissant, almond cream, sliced almond, dan icing sugar.",
    price: 42000,
    cost: 20500,
    image: getStableProductImageBySku("DST-CRS-ALM"),
    badges: ["new"],
    availability: "available",
    stock: 5,
    lowStockThreshold: 8,
    sku: "DST-CRS-ALM"
  },
  {
    id: "prd-010",
    outletId: "outlet-001",
    categoryId: "cat-bundle",
    name: "Brunch for Two",
    description: "Dua minuman signature, satu rice bowl, satu pasta, dan dessert sharing.",
    price: 189000,
    compareAtPrice: 225000,
    cost: 93000,
    image: getStableProductImageBySku("BND-BRN-TWO"),
    badges: ["promo", "signature"],
    availability: "available",
    stock: 12,
    lowStockThreshold: 5,
    sku: "BND-BRN-TWO"
  }
];
