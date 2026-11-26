"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  Clock3,
  ImageIcon,
  Printer,
  ReceiptText,
  Save,
  ShieldCheck,
  Smartphone,
  Store,
  WalletCards
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CollapsibleMotion } from "@/components/ui/collapsible-motion";
import { FormField, PremiumInput } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/dashboard/page-header";
import { mockOutlet } from "@/data/mock-outlet";
import { DEFAULT_TIMEZONE, INDONESIA_TIMEZONES, getTimezoneCode, isValidOutletTimezone } from "@/lib/timezones";
import { cn } from "@/lib/utils";

type OutletSettings = {
  name: string;
  address: string;
  city: string;
  phone: string;
  whatsapp: string;
  taxRate: string;
  serviceRate: string;
  qrisEnabled: boolean;
  isOpen: boolean;
  logoUrl: string;
  coverUrl: string;
  openHours: string;
  timezone: string;
  averagePrepTimeMinutes: string;
  receiptPaperSize: "58mm" | "80mm";
  receiptAutoPrint: boolean;
  attendanceClockInTime: string;
  attendanceClockOutTime: string;
  attendanceLateToleranceMinutes: string;
};

type OutletResponse = {
  error?: string;
  outlet?: {
    name: string;
    address: string;
    city: string;
    phone?: string;
    whatsapp?: string | null;
    logoUrl?: string | null;
    coverUrl?: string | null;
    openHours: string;
    timezone?: string;
    averagePrepTimeMinutes: number;
    taxPercent: number;
    serviceChargePercent: number;
    qrisEnabled?: boolean;
    isOpen: boolean;
    receiptPaperSize?: "58mm" | "80mm";
    receiptAutoPrint?: boolean;
    attendanceClockInTime?: string;
    attendanceClockOutTime?: string;
    attendanceLateToleranceMinutes?: number;
  };
};

type TwoFactorStatusResponse = {
  error?: string;
  twoFactor?: {
    required: boolean;
    enabled: boolean;
    confirmedAt: string | null;
  };
};

const fallbackSettings: OutletSettings = {
  name: mockOutlet.name,
  address: mockOutlet.address,
  city: mockOutlet.city,
  phone: mockOutlet.phone,
  whatsapp: "6281291960227",
  taxRate: String(mockOutlet.taxPercent),
  serviceRate: String(mockOutlet.serviceChargePercent),
  qrisEnabled: true,
  isOpen: mockOutlet.isOpen,
  logoUrl: "",
  coverUrl: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4",
  openHours: mockOutlet.openHours,
  timezone: mockOutlet.timezone ?? DEFAULT_TIMEZONE,
  averagePrepTimeMinutes: String(mockOutlet.averagePrepTimeMinutes),
  receiptPaperSize: "58mm",
  receiptAutoPrint: false,
  attendanceClockInTime: "08:00",
  attendanceClockOutTime: "17:00",
  attendanceLateToleranceMinutes: "10"
};

export default function SettingsPage() {
  const toast = useToast();
  const [form, setForm] = useState<OutletSettings>(fallbackSettings);
  const [source, setSource] = useState<"api" | "mock">("mock");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [twoFactor, setTwoFactor] = useState<TwoFactorStatusResponse["twoFactor"] | null>(null);
  const [openGroups, setOpenGroups] = useState({
    security: true,
    profile: true,
    payment: true,
    timezone: true,
    attendance: true,
    printer: true,
    whatsapp: true,
    tax: false,
    branding: false
  });
  const selectedTimezone = isValidOutletTimezone(form.timezone) ? form.timezone : DEFAULT_TIMEZONE;
  const outletTimePreview = new Intl.DateTimeFormat("id-ID", {
    timeZone: selectedTimezone,
    dateStyle: "medium",
    timeStyle: "short",
    hour12: false
  }).format(new Date());

  const loadSettings = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch("/api/outlets/current", { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as OutletResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/settings";
        return;
      }

      if (!response.ok || !data.outlet) {
        setSource("mock");
        setForm(fallbackSettings);
        toast.error("Settings memakai data demo", data.error ?? "Database belum aktif.");
        return;
      }

      setSource("api");
      setForm({
        name: data.outlet.name,
        address: data.outlet.address,
        city: data.outlet.city,
        phone: data.outlet.phone ?? "",
        whatsapp: data.outlet.whatsapp ?? "",
        taxRate: String(data.outlet.taxPercent),
        serviceRate: String(data.outlet.serviceChargePercent),
        qrisEnabled: data.outlet.qrisEnabled ?? true,
        isOpen: data.outlet.isOpen,
        logoUrl: data.outlet.logoUrl ?? "",
        coverUrl: data.outlet.coverUrl ?? "",
        openHours: data.outlet.openHours,
        timezone: isValidOutletTimezone(data.outlet.timezone) ? data.outlet.timezone : DEFAULT_TIMEZONE,
        averagePrepTimeMinutes: String(data.outlet.averagePrepTimeMinutes),
        receiptPaperSize: data.outlet.receiptPaperSize === "80mm" ? "80mm" : "58mm",
        receiptAutoPrint: Boolean(data.outlet.receiptAutoPrint),
        attendanceClockInTime: data.outlet.attendanceClockInTime ?? "08:00",
        attendanceClockOutTime: data.outlet.attendanceClockOutTime ?? "17:00",
        attendanceLateToleranceMinutes: String(data.outlet.attendanceLateToleranceMinutes ?? 10)
      });
    } catch {
      setSource("mock");
      setForm(fallbackSettings);
      toast.error("Settings memakai data demo", "API belum bisa diakses atau database belum aktif.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const loadTwoFactorStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/account/2fa/status", { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as TwoFactorStatusResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/settings";
        return;
      }

      if (response.ok && data.twoFactor) {
        setTwoFactor(data.twoFactor);
      }
    } catch {
      setTwoFactor(null);
    }
  }, []);

  useEffect(() => {
    loadTwoFactorStatus();
  }, [loadTwoFactorStatus]);

  const saveSettings = async () => {
    if (source === "mock") {
      toast.error("Database belum aktif", "Settings butuh PostgreSQL dan session login.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/outlets/current/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          address: form.address,
          city: form.city,
          phone: form.phone,
          whatsapp: form.whatsapp,
          taxRate: Number(form.taxRate),
          serviceRate: Number(form.serviceRate),
          qrisEnabled: form.qrisEnabled,
          isOpen: form.isOpen,
          logoUrl: form.logoUrl,
          coverUrl: form.coverUrl,
          openHours: form.openHours,
          timezone: selectedTimezone,
          averagePrepTimeMinutes: Number(form.averagePrepTimeMinutes),
          receiptPaperSize: form.receiptPaperSize,
          receiptAutoPrint: form.receiptAutoPrint,
          attendanceClockInTime: form.attendanceClockInTime,
          attendanceClockOutTime: form.attendanceClockOutTime,
          attendanceLateToleranceMinutes: Number(form.attendanceLateToleranceMinutes)
        })
      });
      const data = (await response.json().catch(() => ({}))) as OutletResponse;

      if (!response.ok) {
        toast.error("Settings gagal disimpan", data.error ?? "Periksa input outlet.");
        return;
      }

      toast.success("Settings tersimpan", "Menu pelanggan, POS, dan QR order memakai konfigurasi terbaru.");
      await loadSettings();
    } catch {
      toast.error("Settings gagal disimpan", "API belum bisa diakses.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Outlet configuration"
        title="Settings outlet"
        description="Atur profil, checkout, dan tampilan menu pelanggan."
        action={
          <Button onClick={saveSettings} disabled={saving || loading}>
            <Save className="size-4" />
            {saving ? "Menyimpan..." : "Simpan"}
          </Button>
        }
      />

      <section className="mb-5 flex flex-wrap gap-2">
        <Badge variant={source === "api" ? "success" : "secondary"}>
          <BadgeCheck className="mr-1 size-3" />
          {source === "api" ? "Database aktif" : "Demo fallback"}
        </Badge>
        <Badge variant={form.qrisEnabled ? "success" : "secondary"}>QRIS {form.qrisEnabled ? "aktif" : "nonaktif"}</Badge>
        <Badge variant={form.isOpen ? "success" : "secondary"}>Outlet {form.isOpen ? "buka" : "tutup"}</Badge>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <SettingsAccordion
          title="Keamanan akun"
          description="2FA wajib untuk semua user internal."
          icon={<ShieldCheck className="size-5" />}
          open={openGroups.security}
          onToggle={() => toggleGroup("security")}
          className="xl:col-span-2"
        >
          <TwoFactorSecurityPanel twoFactor={twoFactor} />
        </SettingsAccordion>

        <SettingsAccordion
          title="Profil outlet"
          description="Identitas utama outlet."
          icon={<Store className="size-5" />}
          open={openGroups.profile}
          onToggle={() => toggleGroup("profile")}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Nama outlet" value={form.name} onChange={(value) => update("name", value)} />
            <Field label="Nomor kontak" value={form.phone} onChange={(value) => update("phone", value)} />
            <Field label="Alamat" value={form.address} onChange={(value) => update("address", value)} className="md:col-span-2" />
            <Field label="Kota" value={form.city} onChange={(value) => update("city", value)} />
            <Field label="Jam operasional" value={form.openHours} onChange={(value) => update("openHours", value)} />
          </div>
        </SettingsAccordion>

        <SettingsAccordion
          title="Pembayaran"
          description="QRIS dan status outlet."
          icon={<WalletCards className="size-5" />}
          open={openGroups.payment}
          onToggle={() => toggleGroup("payment")}
        >
          <div className="space-y-3">
            <ToggleRow
              title="QRIS pelanggan"
              description="Tampil setelah order QR dibuat."
              active={form.qrisEnabled}
              onClick={() => setForm((current) => ({ ...current, qrisEnabled: !current.qrisEnabled }))}
            />
            <ToggleRow
              title="Outlet buka"
              description="Tampil di menu pelanggan."
              active={form.isOpen}
              onClick={() => setForm((current) => ({ ...current, isOpen: !current.isOpen }))}
            />
          </div>
        </SettingsAccordion>

        <SettingsAccordion
          title="Zona waktu outlet"
          description="Digunakan untuk menghitung omzet harian, laporan, dan waktu struk sesuai wilayah outlet."
          icon={<Clock3 className="size-5" />}
          open={openGroups.timezone}
          onToggle={() => toggleGroup("timezone")}
          className="xl:col-span-2"
        >
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              {INDONESIA_TIMEZONES.map((option) => {
                const selected = selectedTimezone === option.timezone;

                return (
                  <button
                    key={option.timezone}
                    type="button"
                    className={cn(
                      "group flex min-h-28 w-full flex-col justify-between rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:min-h-32",
                      selected
                        ? "border-primary bg-primary/10 shadow-sm"
                        : "border-border bg-card hover:border-primary/40 hover:bg-secondary/70 dark:border-white/10"
                    )}
                    onClick={() => update("timezone", option.timezone)}
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span>
                        <span className="block text-sm font-semibold text-foreground">{option.title}</span>
                        <span className="mt-2 block text-xs leading-5 text-muted-foreground">{option.description}</span>
                      </span>
                      <CheckCircle2 className={cn("size-5 shrink-0 transition", selected ? "text-primary" : "text-muted-foreground/40")} />
                    </span>
                    <span className="mt-4 inline-flex w-fit rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                      {option.code}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="rounded-2xl border border-border bg-secondary/60 p-4 text-sm dark:border-white/10">
              <span className="font-semibold text-foreground">Waktu outlet sekarang:</span>{" "}
              <span className="text-muted-foreground">
                {outletTimePreview} {getTimezoneCode(selectedTimezone)}
              </span>
            </div>
          </div>
        </SettingsAccordion>

        <SettingsAccordion
          title="Pengaturan Absensi"
          description="Jam masuk, jam pulang, dan batas toleransi telat staff."
          icon={<Clock3 className="size-5" />}
          open={openGroups.attendance}
          onToggle={() => toggleGroup("attendance")}
          className="xl:col-span-2"
        >
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Jam masuk" type="time" value={form.attendanceClockInTime} onChange={(value) => update("attendanceClockInTime", value)} />
            <Field label="Jam pulang" type="time" value={form.attendanceClockOutTime} onChange={(value) => update("attendanceClockOutTime", value)} />
            <Field
              label="Toleransi telat menit"
              type="number"
              value={form.attendanceLateToleranceMinutes}
              onChange={(value) => update("attendanceLateToleranceMinutes", value)}
            />
            <div className="rounded-2xl border border-border bg-secondary/60 p-4 text-sm leading-6 text-muted-foreground dark:border-white/10 md:col-span-3">
              Absensi yang melewati jam masuk + toleransi akan ditandai telat.
            </div>
          </div>
        </SettingsAccordion>

        <SettingsAccordion
          title="Printer struk"
          description="Browser Print untuk printer thermal USB/LAN."
          icon={<Printer className="size-5" />}
          open={openGroups.printer}
          onToggle={() => toggleGroup("printer")}
          className="xl:col-span-2"
        >
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="rounded-2xl border border-border bg-card p-4 dark:border-white/10">
              <p className="text-sm font-semibold">Receipt paper size</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Default ukuran struk untuk halaman print transaksi.</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {(["58mm", "80mm"] as const).map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={cn(
                      "min-h-11 rounded-2xl border px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                      form.receiptPaperSize === size
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                    onClick={() => update("receiptPaperSize", size)}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <ToggleRow
                title="Auto print setelah transaksi paid"
                description="Setelah Bayar Langsung sukses, POS membuka halaman struk dengan dialog print browser."
                active={form.receiptAutoPrint}
                onClick={() => setForm((current) => ({ ...current, receiptAutoPrint: !current.receiptAutoPrint }))}
              />
              <div className="rounded-2xl border border-border bg-secondary/60 p-4 text-sm leading-6 text-muted-foreground dark:border-white/10">
                <span className="font-semibold text-foreground">Browser Print.</span> Gunakan dialog print browser untuk printer thermal USB/LAN.
              </div>
            </div>
          </div>
        </SettingsAccordion>

        <SettingsAccordion
          title="WhatsApp"
          description="Nomor follow-up pelanggan."
          icon={<Smartphone className="size-5" />}
          open={openGroups.whatsapp}
          onToggle={() => toggleGroup("whatsapp")}
        >
          <Field label="Nomor WhatsApp" value={form.whatsapp} onChange={(value) => update("whatsapp", value)} />
        </SettingsAccordion>

        <SettingsAccordion
          title="Pajak & service"
          description="Hitungan checkout QR dan POS."
          icon={<ReceiptText className="size-5" />}
          open={openGroups.tax}
          onToggle={() => toggleGroup("tax")}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Pajak (%)" type="number" value={form.taxRate} onChange={(value) => update("taxRate", value)} />
            <Field label="Service (%)" type="number" value={form.serviceRate} onChange={(value) => update("serviceRate", value)} />
            <Field
              label="Prep (menit)"
              type="number"
              value={form.averagePrepTimeMinutes}
              onChange={(value) => update("averagePrepTimeMinutes", value)}
            />
          </div>
        </SettingsAccordion>

        <SettingsAccordion
          title="Branding"
          description="Logo dan cover menu pelanggan."
          icon={<ImageIcon className="size-5" />}
          open={openGroups.branding}
          onToggle={() => toggleGroup("branding")}
          className="xl:col-span-2"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Logo URL" value={form.logoUrl} onChange={(value) => update("logoUrl", value)} />
            <Field label="Cover URL" value={form.coverUrl} onChange={(value) => update("coverUrl", value)} />
          </div>
        </SettingsAccordion>
      </section>
    </>
  );

  function update(key: keyof OutletSettings, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function toggleGroup(key: keyof typeof openGroups) {
    setOpenGroups((current) => ({ ...current, [key]: !current[key] }));
  }
}

function TwoFactorSecurityPanel({ twoFactor }: { twoFactor: TwoFactorStatusResponse["twoFactor"] | null }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,420px)] lg:items-stretch">
      <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-card p-4 dark:border-white/10 sm:flex-row sm:p-5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <ShieldCheck className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold">Two-Factor Authentication</p>
            <Badge variant={twoFactor?.enabled ? "success" : "secondary"}>
              {twoFactor?.enabled ? "2FA aktif" : "Belum setup"}
            </Badge>
            <Badge variant={twoFactor?.required ? "success" : "secondary"}>
              {twoFactor?.required ? "Wajib" : "Opsional"}
            </Badge>
          </div>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            Login staff wajib memakai kode authenticator. 2FA tidak bisa dinonaktifkan dari halaman ini.
          </p>
        </div>
      </div>
      <div className="flex min-w-0 items-center rounded-2xl border border-border bg-secondary/60 p-4 text-sm leading-6 text-muted-foreground dark:border-white/10 sm:p-5">
        Reset 2FA user lain dilakukan dari halaman Staff oleh ADMIN/OWNER/MANAGER sesuai izin role.
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  className
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  className?: string;
}) {
  return (
    <FormField label={label} className={className}>
      <PremiumInput type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </FormField>
  );
}

function ToggleRow({
  title,
  description,
  active,
  onClick
}: {
  title: string;
  description: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border p-3 text-left transition hover:bg-secondary dark:border-white/10 sm:gap-4 sm:p-4"
      onClick={onClick}
    >
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${active ? "bg-primary" : "bg-muted"}`}>
        <span className={`absolute top-1 size-5 rounded-full bg-white transition ${active ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

function SettingsAccordion({
  title,
  description,
  icon,
  open,
  onToggle,
  children,
  className
}: {
  title: string;
  description: string;
  icon: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="p-0">
        <button
          type="button"
          className="flex w-full min-w-0 items-center justify-between gap-3 rounded-2xl p-4 text-left transition hover:bg-secondary/60 sm:gap-4 sm:p-5"
          onClick={onToggle}
          aria-expanded={open}
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              {icon}
            </span>
            <span className="min-w-0">
              <CardTitle className="text-base">{title}</CardTitle>
              <span className="mt-1 block text-sm leading-6 text-muted-foreground">{description}</span>
            </span>
          </span>
          <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition", open ? "rotate-180" : "")} />
        </button>
      </CardHeader>
      <CollapsibleMotion open={open}>
        <CardContent className="p-4 pt-0 sm:p-5 sm:pt-0">{children}</CardContent>
      </CollapsibleMotion>
    </Card>
  );
}
