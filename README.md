# Outletmu

Monorepo berisi dua produk yang berjalan bersama:

| Path | Produk | Stack |
|---|---|---|
| [`apps/pos`](apps/pos) | **Outletmu POS** — aplikasi kasir untuk kafe & resto: transaksi, stok, laporan pendapatan, QR meja, absensi karyawan | Next.js (App Router), TypeScript, Prisma + PostgreSQL, NextAuth, Tailwind |
| [`apps/landing`](apps/landing) | **Outletmu Landing** — situs pemasaran: halaman fitur/harga, kalkulator ROI, chatbot AI, halaman SEO per segmen | Next.js, TypeScript, GSAP, Framer Motion, Tailwind, Sass |

## Isi repo

- `apps/pos` — POS lengkap dengan RBAC, sesi kasir, manajemen menu, stok rendah, struk, dan laporan harian. Model data ada di `apps/pos/prisma/schema.prisma`.
- `apps/landing` — halaman publik, widget AI yang memanggil proxy `OUTLETMU_AI_ENDPOINT`, dan komponen animasi.

## Menjalankan

Keduanya aplikasi Next.js terpisah dengan `package.json` sendiri.

### POS

```bash
cd apps/pos
npm install
cp .env.example .env          # isi DATABASE_URL, AUTH_SECRET, dsb.
npx prisma migrate deploy
npx prisma db seed
npm run dev
```

### Landing

```bash
cd apps/landing
npm install
cp .env.example .env
npm run dev
```

## Konfigurasi

Semua konfigurasi lewat environment variable; daftarnya ada di `apps/*/.env.example`.
**Jangan pernah commit `.env` asli** — file itu sudah masuk `.gitignore`.

## Lisensi

[MIT](LICENSE) © 2026 Jaki
