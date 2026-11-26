# PROJECT SUMMARY - POSKASIR Outletmu

## Kondisi Project Sekarang

- Project berada di `/home/Jaki/poskasir`.
- Folder ini **bukan git repository aktif** saat terakhir dicek.
- Aplikasi adalah MVP POS SaaS untuk brand **Outletmu / POSKASIR**.
- Routing publik sudah benar:
  - `/` = landing page publik Outletmu / POSKASIR.
  - `/login` = login dashboard.
  - `/register` = request demo / daftar outlet mock + WhatsApp.
  - `/menu/[outletSlug]` = menu pelanggan publik berbasis QR meja.
  - Dashboard routes seperti `/dashboard`, `/pos`, `/orders`, `/products`, `/inventory`, `/tables`, `/staff`, `/settings`, `/reports` diproteksi middleware.
- NextAuth credentials login sudah berjalan dengan PostgreSQL dan seed.
- QR meja sudah real: token unik, link menu, QR preview, download PNG/SVG, print page.
- Customer menu sudah punya QR order flow: option/modifier product, cart, checkout wajib nama, QRIS modal, fallback mock order jika API gagal.
- Product CRUD, Inventory stock opname, Staff CRUD, dan Settings update sudah mulai terhubung ke API database.
- Toast global sudah ada.
- Build terakhir berhasil setelah revisi UI QR Meja dan Tambah Produk.
- Catatan operasional penting: setelah menjalankan `npm run build` saat `next dev` masih aktif, restart dev server untuk mencegah error `.next` chunk mismatch seperti `Cannot find module './5873.js'`.

## Stack

- Next.js App Router.
- React 19.
- TypeScript.
- Tailwind CSS v4.
- Prisma ORM.
- PostgreSQL lokal di folder data `.postgres`.
- NextAuth v4 credentials provider.
- bcryptjs untuk password hashing.
- qrcode untuk generate QR.
- Zustand untuk cart/order client state.
- Recharts untuk reports chart.
- Lucide React untuk ikon.

## Script NPM

- `npm run dev` = Next dev server.
- `npm run build` = production build.
- `npm run start` = start production build.
- `npm run lint` = ESLint.
- `npm run prisma:generate` = Prisma generate.
- `npm run prisma:migrate` = Prisma migrate dev.
- `npm run prisma:seed` = seed database.

## File Penting

### App / Routing

- `src/app/page.tsx` - landing page publik.
- `src/components/landing/landing-page.tsx` - UI landing publik.
- `src/app/login/page.tsx` - route login.
- `src/components/auth/login-form.tsx` - form login credentials + show/hide password.
- `src/app/register/page.tsx` - route request demo.
- `src/components/register/request-demo-form.tsx` - request demo mock + WhatsApp.
- `src/app/menu/[outletSlug]/page.tsx` - loader menu pelanggan publik.
- `src/components/menu/customer-menu.tsx` - UI menu pelanggan mobile/desktop, cart, checkout QRIS.
- `src/components/menu/product-option-sheet.tsx` - pilihan modifier produk.
- `src/app/(dashboard)/layout.tsx` - dashboard shell wrapper.
- `src/components/dashboard/dashboard-shell.tsx` - sidebar/mobile header dashboard.
- `src/middleware.ts` - route protection dan role guard.

### Dashboard Pages

- `src/app/(dashboard)/dashboard/page.tsx` + `src/components/dashboard/dashboard-overview.tsx`.
- `src/app/(dashboard)/pos/page.tsx` + `src/components/pos/pos-terminal.tsx`.
- `src/app/(dashboard)/orders/page.tsx` + `src/components/orders/orders-board.tsx`.
- `src/app/(dashboard)/kitchen/page.tsx` + `src/components/kitchen/kitchen-display.tsx`.
- `src/app/(dashboard)/products/page.tsx` + `src/components/products/product-management.tsx`.
- `src/app/(dashboard)/inventory/page.tsx` + `src/components/inventory/inventory-page.tsx`.
- `src/app/(dashboard)/tables/page.tsx` + `src/components/tables/tables-page.tsx`.
- `src/app/(dashboard)/tables/[id]/print/page.tsx` - print QR card 10x15cm.
- `src/app/(dashboard)/staff/page.tsx` - staff CRUD UI.
- `src/app/(dashboard)/settings/page.tsx` - outlet settings UI.
- `src/app/(dashboard)/reports/page.tsx` + `src/components/reports/report-charts.tsx`.
- `src/app/(dashboard)/subscription/page.tsx` + `src/components/subscription/subscription-plans.tsx`.

### UI / Shared

- `src/components/ui/button.tsx` - Button variants/sizes, termasuk `iconSm`.
- `src/components/ui/input.tsx`.
- `src/components/ui/modal.tsx`.
- `src/components/ui/toast.tsx` - ToastProvider + `useToast`.
- `src/components/ui/card.tsx`.
- `src/components/ui/badge.tsx`.
- `src/components/ui/table.tsx`.
- `src/components/dashboard/theme-toggle.tsx` - dark/light toggle.

### Lib / Data / Stores

- `src/auth.ts` - NextAuth config.
- `src/lib/auth-guard.ts` - `requireAuth`.
- `src/lib/prisma.ts` - Prisma client singleton.
- `src/lib/api-utils.ts` - helpers API.
- `src/lib/serializers.ts` - Prisma -> app DTO serializers.
- `src/lib/product-api.ts` - helper normalize product/options.
- `src/lib/staff-api.ts` - staff serializer.
- `src/lib/qr.ts` - QR URL + PNG/SVG generation helper.
- `src/lib/table-token.ts` - token meja.
- `src/lib/order-calculation.ts` - hitung order item/totals.
- `src/lib/orders.ts`.
- `src/lib/menu-data.ts`.
- `src/types/outletmu.ts` - shared app types.
- `src/types/next-auth.d.ts` - session role/outlet typing.
- `src/stores/cart-store.ts` - cart state QR menu.
- `src/stores/order-store.ts` - fallback/client order state.
- `src/data/mock-products.ts`, `mock-outlet.ts`, `mock-orders.ts`, `mock-reports.ts` - fallback demo data.

### Prisma

- `prisma/schema.prisma` - schema utama.
- `prisma/seed.mjs` - seed outlet Kopi Senja, users, tables, categories, products, subscription.
- `prisma/migrations/20260429195400_init/migration.sql` - initial schema.
- `prisma/migrations/20260429203000_stock_logs/migration.sql` - StockLog schema.

## API Yang Sudah Ada

### Auth

- `GET/POST /api/auth/[...nextauth]` - NextAuth.

### Menu Publik

- `GET /api/menu/[outletSlug]?tableToken=...` - ambil outlet, table, categories, products untuk menu QR.

### Tables / QR Meja

- `GET /api/tables` - daftar meja outlet login.
- `POST /api/tables` - tambah meja, token otomatis.
- `PATCH /api/tables/[id]` - update meja.
- `DELETE /api/tables/[id]` - hapus meja.
- `POST /api/tables/[id]/regenerate-token` - regenerate token QR.
- `GET /api/tables/[id]/qr?format=png|svg` - download QR.

### Orders

- `GET /api/orders` - daftar orders protected.
- `POST /api/orders/qr` - create QR order publik dari customer menu.
- `PATCH /api/orders/[id]/status` - update order status.

### POS

- `POST /api/pos/checkout` - checkout POS manual.

### Products

- `GET /api/products` - categories + products outlet.
- `POST /api/products` - tambah produk.
- `PATCH /api/products/[id]` - edit produk, toggle aktif/sold out/options.
- `DELETE /api/products/[id]` - soft delete produk via `HIDDEN` + `isActive=false`.

### Inventory

- `GET /api/inventory` - items + recent stock logs.
- `GET /api/inventory/logs` - stock log list.
- `POST /api/inventory/stock-opname` - update stok product dan simpan `StockLog` type `OPNAME`.

### Staff

- `GET /api/staff` - list staff outlet.
- `POST /api/staff` - owner membuat user staff langsung dengan password sementara.
- `PATCH /api/staff/[id]` - owner edit staff.
- `DELETE /api/staff/[id]` - owner deactivate membership.

### Settings

- `GET /api/outlets/current` - outlet current.
- `PATCH /api/outlets/current/settings` - update name, address, city, phone, whatsapp, tax/service, QRIS, open hours, media URLs, prep time.

### Reports / Subscription

- `GET /api/reports/summary`.
- `GET /api/reports/daily-sales`.
- `GET /api/subscription/current`.

## Database / Prisma / Auth

### Prisma Models

- `User` - auth user, global role, passwordHash.
- `Outlet` - outlet profile/settings.
- `OutletMember` - membership user-outlet + role.
- `OutletTable` - table, token, capacity, area, active.
- `Category`.
- `Product`.
- `ProductOption`.
- `ProductOptionValue`.
- `Order`.
- `OrderItem`.
- `OrderItemModifier`.
- `Transaction`.
- `StockLog`.
- `Subscription`.

### Prisma Enums

- `Role`: `OWNER`, `MANAGER`, `CASHIER`, `KITCHEN`, `STAFF`.
- `Plan`: `STARTER`, `POS_BASIC`, `PRO_AUTOMATION`, `BUSINESS_CUSTOM`, `ENTERPRISE`.
- `SubscriptionStatus`: `ACTIVE`, `PAST_DUE`, `CANCELLED`, `TRIALING`.
- `ProductAvailability`: `AVAILABLE`, `SOLD_OUT`, `HIDDEN`.
- `ProductOptionType`: `SINGLE`, `MULTIPLE`.
- `OrderSource`: `QR_TABLE`, `POS`, `WALK_IN`, `TAKEAWAY`.
- `OrderStatus`: `WAITING`, `PROCESSING`, `READY`, `COMPLETED`, `CANCELLED`.
- `PaymentStatus`: `UNPAID`, `PAID`, `REFUNDED`.
- `PaymentMethod`: `CASH`, `QRIS`, `CARD`, `TRANSFER`.
- `TransactionStatus`: `SUCCESS`, `PENDING`, `FAILED`, `REFUNDED`.
- `StockLogType`: `OPNAME`, `ADJUSTMENT`, `IN`, `OUT`, `WASTE`.

### Auth

- NextAuth credentials provider di `src/auth.ts`.
- JWT session strategy.
- Password hash pakai `bcryptjs`.
- Login mencari `User` by email dan active `OutletMember`.
- Session user berisi:
  - `id`
  - `role`
  - `outletId`
  - `outletSlug`
- Middleware role guard di `src/middleware.ts`.

### Role Access Saat Ini

- OWNER/MANAGER: `/dashboard`, `/products`, `/inventory`, `/tables`, `/reports`, `/staff`, `/settings`, `/subscription`.
- CASHIER: `/pos`, `/orders`.
- KITCHEN: `/orders`, `/kitchen`.
- STAFF: diarahkan ke `/dashboard`, tapi banyak route owner-only.

## Fitur Yang Sudah Jalan

- Landing page publik di `/`, bukan redirect login.
- Login credentials di `/login`.
- Request demo di `/register`.
- Dashboard route protected.
- Dark/light toggle.
- QR meja:
  - list meja dari API.
  - tambah/edit meja.
  - area meja dropdown premium: `Indoor`, `Outdoor`, `Lantai 1-5`.
  - kapasitas kursi pakai custom stepper `[-] angka [+]`.
  - QR token otomatis.
  - preview QR kecil.
  - action utama card: `Buka Menu`, `Copy Link`, titik tiga.
  - dropdown titik tiga: Print, Download PNG, Download SVG, Edit Meja, Regenerate QR, Nonaktifkan, Hapus Meja.
  - confirmation untuk action bahaya.
  - print page `/tables/[id]/print` siap print 10x15cm.
- Customer menu:
  - public route `/menu/kopi-senja?tableToken=K7F9A2P9`.
  - compact mobile UI.
  - search, category chips, featured menu, product cards.
  - product modifiers/options.
  - cart, checkout wajib nama.
  - creates QR order via `/api/orders/qr`, fallback client order jika server unavailable.
  - QRIS modal mock.
  - link kecil “Masuk sebagai staff?”.
- Product management:
  - fetch products/categories from API.
  - tambah produk modal.
  - edit produk modal.
  - toggle aktif/nonaktif.
  - toggle sold out/restock.
  - delete confirmation.
  - product options presets: Temperature, Milk, Sugar, Ice, Add-ons.
  - foto produk UI drag-and-drop/click upload dengan preview dan validasi image.
  - fallback URL input masih ada.
- Inventory:
  - fetch inventory from API.
  - stock opname modal.
  - update product stock.
  - create `StockLog` type `OPNAME`.
  - display low stock, status aman/menipis/habis, recent log.
- Staff:
  - list staff.
  - owner can create staff with temporary password.
  - edit staff.
  - delete/deactivate staff with confirmation.
  - passwordHash not exposed.
- Settings:
  - fetch outlet current.
  - patch outlet settings.
  - toast success/error.
- Toast system global.
- Reports pages exist and render charts.
- Subscription page exists.

## Fitur Yang Masih Mock / Fallback

- Landing/register request demo is mock/WhatsApp flow; no production signup/onboarding.
- QRIS payment is visual/mock, no payment gateway integration.
- Customer menu still falls back to mock/client order behavior if `/api/orders/qr` fails.
- Product image “upload” stores selected image as browser Data URL in `Product.image` payload. This is acceptable for demo but not production; no file storage/S3/local upload endpoint exists.
- POS, Orders, Kitchen started connecting API but still have client/fallback assumptions in UI.
- Reports use API and/or mock data patterns; audit if production accuracy is needed.
- Subscription is seeded/static demo; no billing integration.
- WhatsApp automation is not real; only CTA/settings fields.
- Staff invite does not send real email.
- Inventory only has stock opname; no purchase/restock/waste/stock movement full workflow yet.
- No realtime websocket; polling/client refresh only.

## Bug / Fitur Belum Selesai

- Need production-grade file upload for product photos. Current drag/drop preview can send Data URL, which can bloat DB and API payload.
- Need category CRUD UI/API. Products currently depend on seeded categories.
- Need richer product modifier editor. Current UI uses preset options only.
- Need stronger validation and forms abstraction for Products/Staff/Settings/Tables.
- Need audit of POS/Orders/Kitchen API integration and fallback behavior.
- Need inventory movement types beyond `OPNAME`: IN, OUT, WASTE, ADJUSTMENT flows.
- Need staff role UX clarification for `STAFF` role home/permissions.
- Need order payment update flow and real transaction lifecycle.
- Need production request demo persistence or CRM/WhatsApp integration.
- Need E2E test coverage.
- Need mobile visual QA in browser for all dashboard pages.
- Need avoid running `npm run build` while `next dev` is active, or restart dev immediately after build to avoid `.next` chunk mismatch.

## Prioritas Task Berikutnya

1. Audit POS, Orders, Kitchen flows end-to-end against database and remove/label unclear mock behavior.
2. Implement category CRUD and better product options/modifier editor.
3. Replace product Data URL image demo with real upload strategy or keep URL-only in backend for production safety.
4. Add inventory movement flows: restock, waste, adjustment, stock log filters.
5. Improve staff permissions and route behavior for `STAFF`.
6. Add confirmation/loading/toast consistency pass across remaining dashboard pages.
7. Add E2E smoke tests for login, product CRUD, table QR, QR order, stock opname, staff create/delete, settings patch.
8. Run mobile QA for `/menu/[outletSlug]`, `/tables`, `/products`, `/inventory`, `/settings`.
9. Consider production deployment config and env hardening.

## Cara Menjalankan Project

### Masuk Folder

```bash
cd /home/Jaki/poskasir
```

### Start PostgreSQL Lokal

Jika `.postgres` sudah ada:

```bash
pg_ctl -D .postgres -l /tmp/poskasir-postgres.log -o "-k /tmp" start
```

Jika perlu init DB baru:

```bash
initdb -D .postgres -U postgres --auth=trust
pg_ctl -D .postgres -l /tmp/poskasir-postgres.log -o "-k /tmp" start
psql postgresql://postgres:postgres@localhost:5432/postgres -c 'CREATE DATABASE poskasir;'
```

### Migration + Seed

```bash
npx prisma migrate dev
npm run prisma:seed
```

### Start Dev Server

```bash
npm run dev -- --hostname 0.0.0.0 --port 3002
```

URL:

- Landing: `http://localhost:3002/`
- Login: `http://localhost:3002/login`
- Menu demo: `http://localhost:3002/menu/kopi-senja?tableToken=K7F9A2P9`
- Dashboard: `http://localhost:3002/dashboard`
- Tables: `http://localhost:3002/tables`
- Products: `http://localhost:3002/products`

### Build / Check

```bash
npm run lint
npx tsc --noEmit
npm run build
```

Jika `npm run build` dijalankan saat dev server aktif, restart dev server setelah build:

```bash
# cari PID next dev, lalu kill
ps -ef | grep -E 'next dev|next-server|npm run dev' | grep poskasir
kill <PID>
npm run dev -- --hostname 0.0.0.0 --port 3002
```

## Env Lokal

`.env` saat terakhir dibaca memakai pola:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/poskasir?schema=public"
AUTH_SECRET="poskasir-local-dev-secret-change-before-production"
NEXTAUTH_URL="http://localhost:3002"
NEXT_PUBLIC_APP_URL="http://localhost:3002"
```

## Akun Seed Login

Password semua:

```text
Password123!
```

Akun:

- Owner: `owner@outletmu.test`
- Kasir: `kasir@outletmu.test`
- Kitchen: `kitchen@outletmu.test`

Outlet seed:

- Slug: `kopi-senja`
- Name: `Kopi Senja Heritage`
- Demo table token: `K7F9A2P9`

## Status Verifikasi Terakhir

Sebelum summary ini dibuat, verifikasi terakhir yang sudah dilakukan:

- `npm run lint` pass.
- `npx tsc --noEmit` pass.
- `npm run build` pass.
- Dev server pernah direstart setelah build agar tidak kena mismatch chunk.
- Smoke test sebelumnya:
  - `/` 200.
  - `/login` 200.
  - `/menu/kopi-senja?tableToken=K7F9A2P9` 200.
  - `/dashboard` tanpa login redirect 307 ke `/login`.
  - Login owner via NextAuth berhasil.
  - Protected APIs products/inventory/settings/tables/staff return 200 setelah session owner.
  - Product create/delete, stock opname, settings patch, staff create/delete pernah dites return 2xx; artefak smoke test dibersihkan.

## Prompt Lanjutan Untuk Sesi Codex Baru

Gunakan prompt ini di sesi baru:

```text
Saya ingin lanjut mengembangkan project POSKASIR Outletmu di /home/Jaki/poskasir.

Baca PROJECT_SUMMARY.md dulu. Jangan asumsikan state dari sesi lama selain isi summary dan codebase saat ini.

Konteks penting:
- Next.js App Router + TypeScript + Tailwind + Prisma + NextAuth credentials.
- PostgreSQL lokal pakai .postgres dan DATABASE_URL di .env.
- Landing publik, login, request demo, QR menu, QR meja, Product CRUD, Inventory stock opname, Staff CRUD, Settings update sudah ada.
- Build terakhir pass.
- Jangan refactor besar-besaran. Jaga brand Outletmu/POSKASIR.
- Jangan hapus fallback mock kecuali jelas diganti API yang stabil.
- Setelah npm run build, restart next dev agar tidak terjadi .next chunk mismatch.

Prioritas berikutnya:
1. Audit POS, Orders, Kitchen end-to-end dengan database dan rapikan fallback/mock behavior.
2. Tambahkan Category CRUD.
3. Perbaiki product image upload agar production-safe, bukan Data URL ke DB.
4. Tambahkan inventory movement restock/waste/adjustment.
5. Tambahkan E2E/smoke test untuk login, product CRUD, QR meja, QR order, stock opname, staff, settings.

Mulai dengan membaca file terkait, lalu buat rencana singkat sebelum edit. Pastikan npm run lint, npx tsc --noEmit, dan npm run build tetap pass.
```
