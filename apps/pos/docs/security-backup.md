# Security Backup Checklist

## Backup Database

- Jalankan `pg_dump` harian untuk database production.
- Simpan backup di lokasi luar VPS utama, misalnya object storage, NAS terpisah, atau server backup.
- Jangan hanya menyimpan backup di VPS yang sama dengan aplikasi.
- Gunakan retention minimal 7-14 hari.
- Enkripsi backup jika berisi data pelanggan, transaksi, staff, atau konfigurasi outlet.
- Uji restore secara berkala ke database staging.

Contoh backup:

```bash
pg_dump "$DATABASE_URL" > "backup-poskasir-$(date +%F).sql"
```

Script opsional di repo:

```bash
DATABASE_URL="$DATABASE_URL" scripts/backup-db.sh
```

Script menyimpan file ke `/home/Jaki/db-backups` secara default dan memakai `DATABASE_URL` dari environment aktif. Jangan menulis credential database langsung ke script atau command history.

Contoh restore:

```bash
psql "$DATABASE_URL" < backup-poskasir-2026-05-01.sql
```

## Secrets

- Jangan commit `.env` atau file backup yang berisi credentials.
- `AUTH_SECRET` production wajib kuat, acak, dan minimal 32 karakter.
- Rotasi secret jika pernah bocor.
- Batasi akses backup hanya untuk admin yang memang membutuhkan.

## Operational Notes

- Simpan catatan waktu backup, hasil backup, dan hasil restore test.
- Monitor ukuran backup agar kegagalan `pg_dump` cepat terdeteksi.
- Untuk deployment multi-instance, pindahkan rate limit in-memory ke Redis atau Upstash.
- Jalankan `npm run build` sampai sukses sebelum restart `outletmu-kasir`; jangan restart service dari build yang gagal.
- Rekomendasi systemd hardening ringan: tambahkan `ExecStartPre=/usr/bin/test -f /home/Jaki/kasir/.next/BUILD_ID` lewat override agar service tidak naik kalau build belum ada.
