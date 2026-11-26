import type { Outlet } from "@/types/outletmu";

export const mockOutlet: Outlet = {
  id: "outlet-001",
  slug: "kopi-senja",
  name: "Kopi Senja Heritage",
  brandName: "Outletmu",
  type: "cafe",
  address: "Jl. Braga No. 27",
  city: "Bandung",
  phone: "+62 812-8822-1001",
  plan: "business-custom",
  isOpen: true,
  openHours: "08.00 - 22.00",
  timezone: "Asia/Jakarta",
  averagePrepTimeMinutes: 18,
  serviceChargePercent: 5,
  taxPercent: 10,
  tables: [
    {
      id: "table-01",
      number: "01",
      name: "Meja 01 - Window Bar",
      token: "K7F9A2P9",
      capacity: 2,
      area: "indoor",
      isActive: true
    },
    {
      id: "table-02",
      number: "02",
      name: "Meja 02 - Communal",
      token: "J2M4R8Q1",
      capacity: 6,
      area: "indoor",
      isActive: true
    },
    {
      id: "table-03",
      number: "03",
      name: "Meja 03 - Terrace",
      token: "B8X1N5T4",
      capacity: 4,
      area: "outdoor",
      isActive: true
    },
    {
      id: "table-04",
      number: "04",
      name: "Meja 04 - Private",
      token: "P3L7D6V2",
      capacity: 4,
      area: "vip",
      isActive: false
    }
  ]
};
