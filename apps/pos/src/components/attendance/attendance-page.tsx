"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Camera, CheckCircle2, Clock, ClipboardCheck, RefreshCcw, Search, Trash2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PremiumInput, PremiumTextarea, SegmentedChoice } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { DataTable, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/dashboard/page-header";
import { cn } from "@/lib/utils";

const rangeOptions = [
  { value: "today", label: "Hari ini" },
  { value: "7d", label: "7 hari" },
  { value: "30d", label: "30 hari" }
];

type AttendanceRange = "today" | "7d" | "30d";
type AttendanceType = "CHECK_IN" | "CHECK_OUT";
type AttendanceStatus = "VALID" | "NEED_REVIEW" | "REJECTED";
type AttendanceSource = "WHATSAPP_OPENCLAW" | "WEB_FACE";
type AttendanceVerificationStatus = "PENDING" | "APPROVED" | "REJECTED";
type AttendanceLateStatus = "NOT_APPLICABLE" | "ON_TIME" | "LATE";

type AttendanceSummary = {
  total: number;
  checkIn: number;
  checkOut: number;
  needsReview: number;
};

type AttendanceLog = {
  id: string;
  staffId?: string | null;
  staffName: string;
  staffEmail?: string | null;
  staffRole?: string | null;
  type: AttendanceType;
  status: AttendanceStatus;
  source: AttendanceSource;
  messageTimestamp: string;
  recordedAt: string;
  note?: string | null;
  hasPhoto: boolean;
  canViewPhoto?: boolean;
  canDelete?: boolean;
  canVerify?: boolean;
  photoUrl?: string | null;
  faceVerified?: boolean;
  faceDistance?: string | null;
  faceThreshold?: number;
  verificationStatus?: AttendanceVerificationStatus;
  verifiedAt?: string | null;
  rejectReason?: string | null;
  lateStatus?: AttendanceLateStatus;
  scheduledClockInTime?: string | null;
  scheduledClockOutTime?: string | null;
  whatsappPhone?: string | null;
};

type AttendanceResponse = {
  logs?: AttendanceLog[];
  summary?: AttendanceSummary;
  outletTimezone?: string;
  error?: string;
  message?: string;
};

const emptySummary: AttendanceSummary = {
  total: 0,
  checkIn: 0,
  checkOut: 0,
  needsReview: 0
};

type PhotoPreview = {
  log: AttendanceLog;
  objectUrl?: string;
  error?: string;
};

export function AttendancePage() {
  const toast = useToast();
  const [range, setRange] = useState<AttendanceRange>("today");
  const [query, setQuery] = useState("");
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [summary, setSummary] = useState<AttendanceSummary>(emptySummary);
  const [outletTimezone, setOutletTimezone] = useState("Asia/Jakarta");
  const [loading, setLoading] = useState(true);
  const [photoPreview, setPhotoPreview] = useState<PhotoPreview | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AttendanceLog | null>(null);
  const [deletingAttendance, setDeletingAttendance] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<AttendanceLog | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [verifyingAttendance, setVerifyingAttendance] = useState(false);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range });
      const trimmedQuery = query.trim();
      if (trimmedQuery.length >= 2) params.set("q", trimmedQuery);
      const response = await fetch(`/api/staff/attendance?${params.toString()}`, { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as AttendanceResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/staff/attendance";
        return;
      }

      if (!response.ok || !Array.isArray(data.logs)) {
        toast.error("Absensi gagal dimuat", data.message ?? data.error ?? "Coba refresh halaman.");
        setLogs([]);
        setSummary(emptySummary);
        return;
      }

      setLogs(data.logs);
      setSummary(data.summary ?? buildSummary(data.logs));
      setOutletTimezone(data.outletTimezone ?? "Asia/Jakarta");
    } catch {
      toast.error("Absensi gagal dimuat", "API belum bisa diakses.");
      setLogs([]);
      setSummary(emptySummary);
    } finally {
      setLoading(false);
    }
  }, [query, range, toast]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadAttendance();
    }, 400);

    return () => window.clearTimeout(timeout);
  }, [loadAttendance]);

  const activeFilterLabel = useMemo(
    () => rangeOptions.find((option) => option.value === range)?.label ?? "Hari ini",
    [range]
  );

  const closePhotoPreview = () => {
    if (photoPreview?.objectUrl) URL.revokeObjectURL(photoPreview.objectUrl);
    setPhotoPreview(null);
  };

  const openPhotoPreview = async (log: AttendanceLog) => {
    if (!log.photoUrl || !log.canViewPhoto) {
      toast.error("Foto absensi belum tersedia.");
      return;
    }

    setPhotoPreview({ log });

    try {
      const response = await fetch(log.photoUrl, { cache: "no-store" });

      if (response.status === 403) {
        setPhotoPreview({ log, error: "Anda tidak punya akses untuk melihat foto absensi." });
        return;
      }

      if (response.status === 404) {
        setPhotoPreview({ log, error: "Foto absensi belum tersedia." });
        return;
      }

      if (!response.ok) {
        setPhotoPreview({ log, error: "Foto absensi belum bisa dibuka." });
        return;
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      setPhotoPreview((current) => {
        if (current?.objectUrl) URL.revokeObjectURL(current.objectUrl);
        return { log, objectUrl };
      });
    } catch {
      setPhotoPreview({ log, error: "Foto absensi belum bisa dibuka." });
    }
  };

  const openDeleteDialog = (log: AttendanceLog) => {
    if (!log.canDelete) return;
    setDeleteTarget(log);
  };

  const closeDeleteDialog = () => {
    if (deletingAttendance) return;
    setDeleteTarget(null);
  };

  const deleteAttendance = async () => {
    if (!deleteTarget) return;

    setDeletingAttendance(true);
    try {
      const response = await fetch(`/api/attendance/${deleteTarget.id}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as AttendanceResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/staff/attendance";
        return;
      }

      if (!response.ok) {
        toast.error("Gagal menghapus data absensi.", data.message ?? data.error);
        return;
      }

      toast.success("Data absensi berhasil dihapus.");
      setDeleteTarget(null);
      await loadAttendance();
    } catch {
      toast.error("Gagal menghapus data absensi.");
    } finally {
      setDeletingAttendance(false);
    }
  };

  const approveAttendance = async (log: AttendanceLog) => {
    await verifyAttendance(log, "APPROVED");
  };

  const openRejectDialog = (log: AttendanceLog) => {
    setRejectTarget(log);
    setRejectReason("");
  };

  const closeRejectDialog = () => {
    if (verifyingAttendance) return;
    setRejectTarget(null);
    setRejectReason("");
  };

  const rejectAttendance = async () => {
    if (!rejectTarget || !rejectReason.trim()) return;
    await verifyAttendance(rejectTarget, "REJECTED", rejectReason.trim());
  };

  const verifyAttendance = async (log: AttendanceLog, status: "APPROVED" | "REJECTED", reason?: string) => {
    setVerifyingAttendance(true);
    try {
      const response = await fetch(`/api/attendance/${log.id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          part: log.type === "CHECK_IN" ? "clockIn" : "clockOut",
          status,
          reason
        })
      });
      const data = (await response.json().catch(() => ({}))) as AttendanceResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/staff/attendance";
        return;
      }

      if (!response.ok) {
        toast.error(status === "APPROVED" ? "Gagal menyetujui absensi." : "Gagal menolak absensi.", data.message ?? data.error);
        return;
      }

      toast.success(status === "APPROVED" ? "Absensi disetujui." : "Absensi ditolak.");
      setRejectTarget(null);
      setRejectReason("");
      await loadAttendance();
    } catch {
      toast.error(status === "APPROVED" ? "Gagal menyetujui absensi." : "Gagal menolak absensi.");
    } finally {
      setVerifyingAttendance(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Staff attendance"
        title="Absensi Staff"
        description="Pantau absen masuk dan pulang staff dari WhatsApp OpenClaw untuk diverifikasi manual oleh admin."
        action={
          <Button variant="outline" onClick={loadAttendance} disabled={loading}>
            <RefreshCcw className={cn("size-4", loading ? "animate-spin" : "")} />
            Refresh
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard title="Total absen" value={summary.total} icon={ClipboardCheck} />
        <SummaryCard title="Masuk" value={summary.checkIn} icon={CheckCircle2} tone="success" />
        <SummaryCard title="Pulang" value={summary.checkOut} icon={Clock} tone="secondary" />
        <SummaryCard title="Perlu review" value={summary.needsReview} icon={AlertTriangle} tone="warning" />
      </div>

      <Card className="border-border/80 shadow-soft">
        <CardContent className="grid gap-3 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(240px,360px)_auto] lg:items-center">
          <SegmentedChoice value={range} options={rangeOptions} onChange={(value) => setRange(value as AttendanceRange)} />
          <label className="relative block" htmlFor="attendance-search">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <PremiumInput
              id="attendance-search"
              className="pl-10"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari staff, email, nomor WhatsApp..."
            />
          </label>
          <div className="flex min-h-11 items-center gap-2 rounded-2xl border border-border/70 bg-secondary/45 px-4 text-sm text-muted-foreground">
            <ClipboardCheck className="size-4 shrink-0 text-primary" />
            <span>
              <span className="font-semibold text-foreground">{logs.length}</span> tampil · {activeFilterLabel}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card className="mt-4 overflow-hidden border-border/80 shadow-soft">
        <CardHeader className="flex flex-col gap-3 border-b border-border/70 p-4 sm:p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-lg">Riwayat absensi</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Bukti foto disimpan internal, tanpa menampilkan path lokal.</p>
          </div>
          <Badge variant="outline">Verifikasi manual admin</Badge>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="space-y-3 p-4 sm:p-5">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-2xl bg-secondary" />
              ))}
            </div>
          ) : logs.length ? (
            <>
              <div className="space-y-3 p-3 md:hidden">
                {logs.map((log) => (
                  <AttendanceMobileCard
                    key={log.id}
                    log={log}
                    timezone={outletTimezone}
                    onViewPhoto={() => openPhotoPreview(log)}
                    onApprove={() => approveAttendance(log)}
                    onReject={() => openRejectDialog(log)}
                    onDelete={() => openDeleteDialog(log)}
                    actionDisabled={deletingAttendance || verifyingAttendance}
                  />
                ))}
              </div>
              <div className="hidden px-2 pb-2 pt-1 md:block">
                <DataTable className="min-w-[1240px]">
                  <THead className="bg-secondary/45 text-xs uppercase">
                    <TR>
                      <TH className="px-3 py-3">Staff</TH>
                      <TH className="px-3 py-3">Type</TH>
                      <TH className="px-3 py-3">Waktu</TH>
                      <TH className="px-3 py-3">Telat</TH>
                      <TH className="px-3 py-3">Verifikasi manual</TH>
                      <TH className="px-3 py-3">Sumber</TH>
                      <TH className="px-3 py-3">Bukti Foto</TH>
                      <TH className="px-3 py-3">Catatan</TH>
                      <TH className="px-3 py-3 text-right">Aksi</TH>
                    </TR>
                  </THead>
                  <TBody className="divide-y divide-border/70">
                    {logs.map((log) => (
                      <TR key={log.id} className="transition-colors hover:bg-secondary/35">
                        <TD className="min-w-[190px] px-3 py-3">
                          <p className="font-semibold leading-5">{log.staffName}</p>
                          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                            {log.staffRole ?? "Staff"} · {log.staffEmail ?? "-"}
                          </p>
                          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{log.whatsappPhone ? `WA ${log.whatsappPhone}` : "WA belum diisi"}</p>
                        </TD>
                        <TD className="px-3 py-3">
                          <TypeBadge type={log.type} />
                        </TD>
                        <TD className="min-w-[170px] px-3 py-3 text-sm text-muted-foreground">
                          {formatDateTime(log.messageTimestamp, outletTimezone)}
                        </TD>
                        <TD className="px-3 py-3">
                          <LateStatusBadge status={log.lateStatus} />
                        </TD>
                        <TD className="px-3 py-3">
                          <VerificationStatusBadge status={log.verificationStatus} />
                        </TD>
                        <TD className="px-3 py-3">
                          <SourceBadge source={log.source} />
                        </TD>
                        <TD className="px-3 py-3">
                          <PhotoBadge hasPhoto={log.hasPhoto} />
                        </TD>
                        <TD className="max-w-[220px] px-3 py-3 text-sm leading-6 text-muted-foreground">
                          {log.note ?? "-"}
                        </TD>
                        <TD className="px-3 py-3 text-right">
                          <AttendanceActions
                            log={log}
                            onViewPhoto={() => openPhotoPreview(log)}
                            onApprove={() => approveAttendance(log)}
                            onReject={() => openRejectDialog(log)}
                            onDelete={() => openDeleteDialog(log)}
                            actionDisabled={deletingAttendance || verifyingAttendance}
                          />
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </DataTable>
              </div>
            </>
          ) : (
            <div className="p-4 sm:p-5">
              <div className="rounded-2xl border border-dashed border-border/70 bg-background/60 p-8 text-center">
                <p className="font-semibold">Belum ada absensi</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Kirim foto selfie terbaru ke WhatsApp bot dengan caption: absen masuk atau absen pulang.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(photoPreview)}
        title={photoPreview ? (photoPreview.log.type === "CHECK_IN" ? "Foto Masuk" : "Foto Pulang") : "Foto absensi"}
        description={photoPreview ? `${photoPreview.log.staffName} · ${formatDateTime(photoPreview.log.messageTimestamp, outletTimezone)}` : undefined}
        onClose={closePhotoPreview}
        className="max-w-2xl"
      >
        {photoPreview ? (
          <div className="space-y-4 p-4 sm:p-5">
            <div className="grid gap-2 sm:grid-cols-3">
              <InfoPill label="Verifikasi" value={getVerificationLabel(photoPreview.log.verificationStatus)} />
              <InfoPill label="Status telat" value={getLateStatusLabel(photoPreview.log.lateStatus)} />
              <InfoPill label="Jadwal" value={getScheduleLabel(photoPreview.log)} />
            </div>
            {photoPreview.log.rejectReason ? (
              <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-3 text-sm leading-6 text-destructive">
                <span className="font-semibold">Alasan ditolak:</span> {photoPreview.log.rejectReason}
              </div>
            ) : null}
            {photoPreview.objectUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Protected blob URL from the attendance photo API cannot use next/image.
              <img
                src={photoPreview.objectUrl}
                alt={`Foto absensi ${photoPreview.log.staffName}`}
                className="max-h-[68dvh] w-full rounded-2xl border border-border object-contain"
              />
            ) : (
              <div className="flex min-h-72 items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/40 p-6 text-center text-sm text-muted-foreground">
                {photoPreview.error ?? "Memuat foto absensi..."}
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus data absensi?"
        description="Data absensi ini akan dihapus permanen dari sistem. Tindakan ini tidak bisa dibatalkan."
        confirmLabel="Hapus Absensi"
        cancelLabel="Batal"
        variant="danger"
        isLoading={deletingAttendance}
        requireCheckbox
        checkboxLabel="Saya mengerti data absensi ini akan dihapus permanen."
        onConfirm={deleteAttendance}
        onCancel={closeDeleteDialog}
      >
        {deleteTarget ? <DeleteAttendanceDetails log={deleteTarget} timezone={outletTimezone} /> : null}
      </ConfirmDialog>

      <Modal
        open={Boolean(rejectTarget)}
        title="Tolak absensi?"
        description="Isi alasan singkat agar staff tahu kenapa absensi perlu diperbaiki."
        onClose={closeRejectDialog}
      >
        <div className="space-y-4 p-4 sm:p-5">
          {rejectTarget ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <InfoPill label="Nama staff" value={rejectTarget.staffName} />
              <InfoPill label="Jenis" value={rejectTarget.type === "CHECK_IN" ? "Masuk" : "Pulang"} />
            </div>
          ) : null}
          <label className="block space-y-2">
            <span className="text-sm font-semibold">Alasan penolakan</span>
            <PremiumTextarea
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              maxLength={180}
              placeholder="Contoh: Foto kurang jelas atau bukan selfie terbaru."
            />
          </label>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={closeRejectDialog} disabled={verifyingAttendance}>
              Batal
            </Button>
            <Button variant="destructive" onClick={rejectAttendance} disabled={verifyingAttendance || !rejectReason.trim()}>
              <XCircle className="size-4" />
              {verifyingAttendance ? "Menyimpan..." : "Tolak Absensi"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

function AttendanceMobileCard({
  log,
  timezone,
  onViewPhoto,
  onApprove,
  onReject,
  onDelete,
  actionDisabled
}: {
  log: AttendanceLog;
  timezone: string;
  onViewPhoto: () => void;
  onApprove: () => void;
  onReject: () => void;
  onDelete: () => void;
  actionDisabled?: boolean;
}) {
  return (
    <article className="rounded-2xl border border-border bg-background/72 p-3 shadow-soft dark:bg-background/34">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{log.staffName}</h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{formatDateTime(log.messageTimestamp, timezone)}</p>
        </div>
        <VerificationStatusBadge status={log.verificationStatus} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <TypeBadge type={log.type} />
        <SourceBadge source={log.source} />
        <PhotoBadge hasPhoto={log.hasPhoto} />
        <LateStatusBadge status={log.lateStatus} />
      </div>
      <div className="mt-3 rounded-2xl bg-secondary/60 p-3 text-xs leading-5 text-muted-foreground">
        <p className="font-semibold text-foreground">Catatan</p>
        <p className="mt-1">{log.note ?? "-"}</p>
      </div>
      <div className="mt-3 flex justify-end">
        <AttendanceActions log={log} onViewPhoto={onViewPhoto} onApprove={onApprove} onReject={onReject} onDelete={onDelete} actionDisabled={actionDisabled} />
      </div>
    </article>
  );
}

function SummaryCard({
  title,
  value,
  icon: Icon,
  tone = "default"
}: {
  title: string;
  value: number;
  icon: typeof ClipboardCheck;
  tone?: "default" | "success" | "secondary" | "warning";
}) {
  const toneClass = {
    default: "bg-primary/10 text-primary",
    success: "bg-success/10 text-success",
    secondary: "bg-secondary text-secondary-foreground",
    warning: "bg-warning/15 text-amber-700 dark:text-amber-300"
  }[tone];

  return (
    <Card className="border-border/80 shadow-soft">
      <CardContent className="flex min-h-[104px] items-center justify-between gap-3 p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold text-muted-foreground">{title}</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
        </div>
        <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-2xl", toneClass)}>
          <Icon className="size-5" />
        </span>
      </CardContent>
    </Card>
  );
}

function TypeBadge({ type }: { type: AttendanceType }) {
  return <Badge variant={type === "CHECK_IN" ? "success" : "secondary"}>{type === "CHECK_IN" ? "Masuk" : "Pulang"}</Badge>;
}

function VerificationStatusBadge({ status }: { status?: AttendanceVerificationStatus }) {
  if (status === "APPROVED") return <Badge variant="success">Disetujui</Badge>;
  if (status === "REJECTED") return <Badge variant="destructive">Ditolak</Badge>;
  return <Badge variant="warning">Menunggu verifikasi</Badge>;
}

function LateStatusBadge({ status }: { status?: AttendanceLateStatus }) {
  if (status === "ON_TIME") return <Badge variant="success">Tepat waktu</Badge>;
  if (status === "LATE") return <Badge variant="warning">Telat</Badge>;
  return <Badge variant="secondary">-</Badge>;
}

function SourceBadge({ source }: { source: AttendanceSource }) {
  return <Badge variant="outline">{source === "WEB_FACE" ? "Absensi Wajah" : "WhatsApp OpenClaw"}</Badge>;
}

function PhotoBadge({ hasPhoto }: { hasPhoto: boolean }) {
  return (
    <Badge variant={hasPhoto ? "outline" : "secondary"} className="gap-1.5">
      <Camera className="size-3.5" />
      {hasPhoto ? "Foto tersimpan" : "Tanpa foto"}
    </Badge>
  );
}

function ActionBadge({ status }: { status: AttendanceStatus }) {
  if (status === "NEED_REVIEW") return <Badge variant="warning">Review manual</Badge>;
  if (status === "REJECTED") return <Badge variant="destructive">Ditolak</Badge>;
  return <Badge variant="secondary">Tercatat</Badge>;
}

function PhotoAction({ log, onViewPhoto }: { log: AttendanceLog; onViewPhoto: () => void }) {
  if (!log.hasPhoto) return <ActionBadge status={log.status} />;

  if (!log.canViewPhoto) {
    return <Badge variant="secondary">Akses terbatas</Badge>;
  }

  return (
    <Button variant="outline" size="sm" onClick={onViewPhoto}>
      <Camera className="size-4" />
      {log.type === "CHECK_IN" ? "Lihat Foto Masuk" : "Lihat Foto Pulang"}
    </Button>
  );
}

function AttendanceActions({
  log,
  onViewPhoto,
  onApprove,
  onReject,
  onDelete,
  actionDisabled
}: {
  log: AttendanceLog;
  onViewPhoto: () => void;
  onApprove: () => void;
  onReject: () => void;
  onDelete: () => void;
  actionDisabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <PhotoAction log={log} onViewPhoto={onViewPhoto} />
      {log.canVerify && log.verificationStatus === "PENDING" ? (
        <>
          <Button variant="outline" size="sm" className="border-success/30 bg-success/5 text-success hover:bg-success/10" disabled={actionDisabled} onClick={onApprove}>
            <CheckCircle2 className="size-4" />
            Approve
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="border border-destructive/20 bg-destructive/5 text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={actionDisabled}
            onClick={onReject}
          >
            <XCircle className="size-4" />
            Reject
          </Button>
        </>
      ) : null}
      {log.canDelete ? (
        <Button
          variant="ghost"
          size="sm"
          className="border border-destructive/20 bg-destructive/5 text-destructive hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/30"
          aria-label={`Hapus absensi ${log.staffName}`}
          disabled={actionDisabled}
          onClick={onDelete}
        >
          <Trash2 className="size-4" />
          Hapus
        </Button>
      ) : null}
    </div>
  );
}

function DeleteAttendanceDetails({ log, timezone }: { log: AttendanceLog; timezone: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <InfoPill label="Nama staff" value={log.staffName} />
      <InfoPill label="Tanggal" value={formatDateOnly(log.messageTimestamp, timezone)} />
      <InfoPill label="Jam masuk" value={log.type === "CHECK_IN" ? formatTimeOnly(log.messageTimestamp, timezone) : "-"} />
      <InfoPill label="Jam pulang" value={log.type === "CHECK_OUT" ? formatTimeOnly(log.messageTimestamp, timezone) : "-"} />
      <InfoPill label="Status verifikasi" value={getVerificationLabel(log.verificationStatus)} />
    </div>
  );
}

function InfoPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-background/72 p-3">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-semibold">{value}</p>
    </div>
  );
}

function buildSummary(logs: AttendanceLog[]): AttendanceSummary {
  return logs.reduce(
    (current, log) => ({
      total: current.total + 1,
      checkIn: current.checkIn + (log.type === "CHECK_IN" ? 1 : 0),
      checkOut: current.checkOut + (log.type === "CHECK_OUT" ? 1 : 0),
      needsReview: current.needsReview + (log.verificationStatus === "PENDING" || log.status === "NEED_REVIEW" ? 1 : 0)
    }),
    emptySummary
  );
}

function formatDateTime(value: string, timezone = "Asia/Jakarta") {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    dateStyle: "medium",
    timeStyle: "short",
    hour12: false
  }).format(new Date(value));
}

function formatDateOnly(value: string, timezone = "Asia/Jakarta") {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    dateStyle: "medium"
  }).format(new Date(value));
}

function formatTimeOnly(value: string, timezone = "Asia/Jakarta") {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: timezone,
    timeStyle: "short",
    hour12: false
  }).format(new Date(value));
}

function getVerificationLabel(status?: AttendanceVerificationStatus) {
  if (status === "APPROVED") return "Disetujui";
  if (status === "REJECTED") return "Ditolak";
  return "Menunggu verifikasi";
}

function getLateStatusLabel(status?: AttendanceLateStatus) {
  if (status === "ON_TIME") return "Tepat waktu";
  if (status === "LATE") return "Telat";
  return "-";
}

function getScheduleLabel(log: AttendanceLog) {
  if (log.type === "CHECK_IN" && log.scheduledClockInTime) return `Masuk ${log.scheduledClockInTime}`;
  if (log.type === "CHECK_OUT" && log.scheduledClockOutTime) return `Pulang ${log.scheduledClockOutTime}`;
  return "-";
}
