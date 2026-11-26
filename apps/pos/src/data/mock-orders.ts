import type { Order } from "@/types/outletmu";
import { getStableProductImageBySku } from "@/lib/product-image";

export const mockOrders: Order[] = [
  {
    id: "ord-001",
    outletId: "outlet-001",
    code: "PK-0942-2187",
    source: "qr",
    channel: "qr-table",
    table: {
      id: "table-01",
      number: "01",
      name: "Meja 01 - Window Bar",
      token: "K7F9A2P9"
    },
    customerName: "Raka",
    items: [
      {
        id: "item-001-a",
        productId: "prd-001",
        productName: "Kopi Susu Senja",
        categoryId: "cat-coffee-milk",
        image: getStableProductImageBySku("COF-SGN-LAT"),
        basePrice: 38000,
        quantity: 2,
        modifiers: [
          { optionId: "temperature", optionName: "Temperature", valueId: "iced", valueName: "Iced", priceDelta: 0 },
          { optionId: "milk", optionName: "Milk option", valueId: "oat-milk", valueName: "Oat Milk", priceDelta: 6000 },
          { optionId: "sugar", optionName: "Sugar level", valueId: "less-sugar", valueName: "Less Sugar", priceDelta: 0 },
          { optionId: "ice", optionName: "Ice level", valueId: "less-ice", valueName: "Less Ice", priceDelta: 0 },
          { optionId: "addons", optionName: "Add-ons", valueId: "extra-shot", valueName: "Extra Shot", priceDelta: 5000 }
        ],
        totalPrice: 49000
      },
      {
        id: "item-001-b",
        productId: "prd-008",
        productName: "Basque Burnt Cheesecake",
        categoryId: "cat-dessert",
        basePrice: 49000,
        quantity: 1,
        modifiers: [],
        totalPrice: 49000
      }
    ],
    subtotal: 147000,
    serviceCharge: 7350,
    tax: 14700,
    total: 169050,
    status: "waiting",
    paymentStatus: "unpaid",
    notes: "Latte less ice.",
    createdAt: new Date(Date.now() - 1000 * 60 * 8).toISOString(),
    estimatedReadyAt: new Date(Date.now() + 1000 * 60 * 10).toISOString()
  },
  {
    id: "ord-002",
    outletId: "outlet-001",
    code: "PK-0958-6041",
    source: "pos",
    channel: "walk-in",
    customerName: "Walk-in / POS",
    items: [
      {
        id: "item-002-a",
        productId: "prd-006",
        productName: "Chicken Mentai Rice",
        categoryId: "cat-main",
        basePrice: 68000,
        quantity: 1,
        modifiers: [
          { optionId: "spice", optionName: "Spice level", valueId: "spicy", valueName: "Spicy", priceDelta: 0 },
          { optionId: "rice", optionName: "Rice", valueId: "extra-rice", valueName: "Extra Rice", priceDelta: 5000 }
        ],
        totalPrice: 73000
      },
      {
        id: "item-002-b",
        productId: "prd-002",
        productName: "Iced Americano",
        categoryId: "cat-black-coffee",
        basePrice: 32000,
        quantity: 1,
        modifiers: [
          { optionId: "temperature", optionName: "Temperature", valueId: "iced", valueName: "Iced", priceDelta: 0 },
          { optionId: "sugar", optionName: "Sugar level", valueId: "no-sugar", valueName: "No Sugar", priceDelta: 0 },
          { optionId: "ice", optionName: "Ice level", valueId: "normal-ice", valueName: "Normal Ice", priceDelta: 0 }
        ],
        totalPrice: 32000
      }
    ],
    subtotal: 105000,
    serviceCharge: 5250,
    tax: 10500,
    total: 120750,
    status: "processing",
    paymentStatus: "paid",
    paymentMethod: "qris",
    createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
    estimatedReadyAt: new Date(Date.now() + 1000 * 60 * 4).toISOString()
  },
  {
    id: "ord-003",
    outletId: "outlet-001",
    code: "PK-1011-9920",
    source: "qr",
    channel: "qr-table",
    table: {
      id: "table-03",
      number: "03",
      name: "Meja 03 - Terrace",
      token: "B8X1N5T4"
    },
    customerName: "Dina",
    items: [
      {
        id: "item-003-a",
        productId: "prd-007",
        productName: "Smoked Beef Carbonara",
        categoryId: "cat-main",
        basePrice: 72000,
        quantity: 2,
        modifiers: [],
        note: "Extra parmesan",
        totalPrice: 72000
      }
    ],
    subtotal: 144000,
    serviceCharge: 7200,
    tax: 14400,
    total: 165600,
    status: "ready",
    paymentStatus: "unpaid",
    notes: "Minta extra parmesan.",
    createdAt: new Date(Date.now() - 1000 * 60 * 28).toISOString(),
    estimatedReadyAt: new Date(Date.now() - 1000 * 60 * 2).toISOString()
  },
  {
    id: "ord-004",
    outletId: "outlet-001",
    code: "PK-0848-4024",
    source: "pos",
    channel: "takeaway",
    customerName: "Takeaway / POS",
    items: [
      {
        id: "item-004-a",
        productId: "prd-010",
        productName: "Brunch for Two",
        categoryId: "cat-bundle",
        basePrice: 189000,
        quantity: 1,
        modifiers: [],
        totalPrice: 189000
      }
    ],
    subtotal: 189000,
    serviceCharge: 9450,
    tax: 18900,
    total: 217350,
    status: "completed",
    paymentStatus: "paid",
    paymentMethod: "cash",
    createdAt: new Date(Date.now() - 1000 * 60 * 72).toISOString(),
    estimatedReadyAt: new Date(Date.now() - 1000 * 60 * 52).toISOString()
  }
];
