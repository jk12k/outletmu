"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { KeyRound, ShieldCheck, Smartphone, Trash2, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, FormFooter, PremiumInput, PremiumSelect } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { ReauthDialog } from "@/components/ui/reauth-dialog";
import { DataTable, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/dashboard/page-header";
import { hasFreshReauth, withReauthHeader } from "@/lib/reauth-client";

type StaffRole = "ADMIN" | "OWNER" | "MANAGER" | "CASHIER" | "KITCHEN" | "STAFF";

type StaffMember = {
  id: string;
  userId: string;
  name: string;
  email: string;
  whatsappPhone?: string | null;
  role: StaffRole;
  isActive: boolean;
  twoFactorEnabled?: boolean;
  twoFactorStatus?: string;
  twoFactorConfirmedAt?: string | null;
  isProtectedSystemAdmin?: boolean;
};

type StaffResponse = {
  error?: string;
  staff?: StaffMember[] | StaffMember;
  temporaryPassword?: string;
};

type SessionResponse = {
  user?: {
    role?: StaffRole;
  };
};

const fallbackStaff: StaffMember[] = [
  { id: "demo-owner", userId: "owner", name: "Owner Kopi Senja", email: "owner@example.outletmu", role: "OWNER", isActive: true, isProtectedSystemAdmin: false },
  { id: "demo-cashier", userId: "cashier", name: "Kasir Kopi Senja", email: "kasir@example.outletmu", role: "CASHIER", isActive: true, isProtectedSystemAdmin: false },
  { id: "demo-kitchen", userId: "kitchen", name: "Kitchen Kopi Senja", email: "kitchen@example.outletmu", role: "KITCHEN", isActive: true, isProtectedSystemAdmin: false }
];

const roles: StaffRole[] = ["ADMIN", "OWNER", "MANAGER", "CASHIER", "KITCHEN", "STAFF"];

export default function StaffPage() {
  const toast = useToast();
  const [staff, setStaff] = useState<StaffMember[]>(fallbackStaff);
  const [source, setSource] = useState<"api" | "mock">("mock");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [resetting2fa, setResetting2fa] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffMember | null>(null);
  const [reset2faTarget, setReset2faTarget] = useState<StaffMember | null>(null);
  const [currentRole, setCurrentRole] = useState<StaffRole | null>(null);
  const [reauthOpen, setReauthOpen] = useState(false);
  const [reauthAfter, setReauthAfter] = useState<(() => void) | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    whatsappPhone: "",
    role: "STAFF" as StaffRole,
    password: ""
  });
  const canManageStaff = currentRole === "ADMIN" || currentRole === "OWNER" || currentRole === "MANAGER";
  const availableRoles =
    currentRole === "ADMIN"
      ? roles
      : currentRole === "MANAGER"
        ? roles.filter((role) => role !== "ADMIN" && role !== "OWNER")
        : roles.filter((role) => role !== "ADMIN");

  useEffect(() => {
    let ignore = false;

    async function loadSessionRole() {
      const session = (await fetch("/api/auth/session")
        .then((response) => response.json())
        .catch(() => null)) as SessionResponse | null;

      if (!ignore && session?.user?.role) {
        setCurrentRole(session.user.role);
      }
    }

    loadSessionRole();

    return () => {
      ignore = true;
    };
  }, []);

  const loadStaff = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch("/api/staff", { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as StaffResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/staff";
        return;
      }

      if (!response.ok || !Array.isArray(data.staff)) {
        setSource("mock");
        setStaff(fallbackStaff);
        toast.error("Staff memakai data demo", data.error ?? "Database belum aktif.");
        return;
      }

      setSource("api");
      setStaff(data.staff);
    } catch {
      setSource("mock");
      setStaff(fallbackStaff);
      toast.error("Staff memakai data demo", "API belum bisa diakses atau database belum aktif.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const openInvite = () => {
    if (!canManageStaff) {
      toast.error("Akses ditolak", "Hanya ADMIN, OWNER, dan MANAGER yang boleh menambah staff.");
      return;
    }

    setEditing(null);
    setForm({ name: "", email: "", whatsappPhone: "", role: "STAFF", password: "" });
    setModalOpen(true);
  };

  const openEdit = (person: StaffMember) => {
    if (isProtectedAdmin(person)) {
      toast.error("Akses ditolak", "Admin sistem dilindungi.");
      return;
    }

    if (!canManagePerson(person)) {
      toast.error("Akses ditolak", "Manager tidak boleh mengubah OWNER atau ADMIN.");
      return;
    }

    setEditing(person);
    setForm({ name: person.name, email: person.email, whatsappPhone: person.whatsappPhone ?? "", role: person.role, password: "" });
    setModalOpen(true);
  };

  const submitStaff = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (source === "mock") {
      toast.error("Database belum aktif", "Undang/edit staff butuh PostgreSQL dan session ADMIN/OWNER/MANAGER.");
      return;
    }

    if (editing && isProtectedAdmin(editing)) {
      toast.error("Akses ditolak", "Admin sistem dilindungi.");
      return;
    }

    if (form.role === "ADMIN" && currentRole !== "ADMIN") {
      toast.error("Akses ditolak", "Hanya ADMIN yang boleh membuat Admin Sistem.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(editing ? `/api/staff/${editing.id}` : "/api/staff", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const data = (await response.json().catch(() => ({}))) as StaffResponse;

      if (!response.ok) {
        toast.error("Staff gagal disimpan", data.error ?? "Pastikan role OWNER/MANAGER dan data valid.");
        return;
      }

      toast.success(
        editing ? "Staff diperbarui" : "Staff berhasil dibuat",
        !editing && data.temporaryPassword ? `Password sementara: ${data.temporaryPassword}` : undefined
      );
      setModalOpen(false);
      await loadStaff();
    } catch {
      toast.error("Staff gagal disimpan", "API belum bisa diakses.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;

    if (source === "mock") {
      toast.error("Database belum aktif", "Hapus staff butuh PostgreSQL dan session ADMIN/OWNER/MANAGER.");
      return;
    }

    if (isProtectedAdmin(deleteTarget)) {
      toast.error("Akses ditolak", "Admin sistem dilindungi.");
      return;
    }

    setDeleting(true);
    try {
      const response = await fetch(`/api/staff/${deleteTarget.id}`, {
        method: "DELETE",
        headers: withReauthHeader()
      });
      const data = (await response.json().catch(() => ({}))) as StaffResponse;

      if (!response.ok) {
        toast.error("Staff gagal dihapus", data.error ?? "Coba lagi.");
        return;
      }

      toast.success("Staff dinonaktifkan");
      setDeleteTarget(null);
      await loadStaff();
    } catch {
      toast.error("Staff gagal dihapus", "API belum bisa diakses.");
    } finally {
      setDeleting(false);
    }
  };

  const confirmReset2fa = async () => {
    if (!reset2faTarget) return;

    if (source === "mock") {
      toast.error("Database belum aktif", "Reset 2FA butuh PostgreSQL dan session ADMIN/OWNER/MANAGER.");
      return;
    }

    if (isProtectedAdmin(reset2faTarget)) {
      toast.error("Akses ditolak", "Admin sistem dilindungi.");
      return;
    }

    setResetting2fa(true);
    try {
      const response = await fetch(`/api/staff/${reset2faTarget.id}/2fa/reset`, {
        method: "POST",
        headers: withReauthHeader()
      });
      const data = (await response.json().catch(() => ({}))) as StaffResponse;

      if (!response.ok) {
        toast.error("Reset 2FA gagal", data.error ?? "Coba lagi.");
        return;
      }

      toast.success("2FA direset", "User wajib setup 2FA ulang saat login berikutnya.");
      setReset2faTarget(null);
      await loadStaff();
    } catch {
      toast.error("Reset 2FA gagal", "API belum bisa diakses.");
    } finally {
      setResetting2fa(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Team access"
        title="Staff"
        description="Kelola akses staff per outlet. MVP membuat user langsung dengan password sementara."
        action={
          canManageStaff ? (
            <Button onClick={openInvite}>
              <UserPlus className="size-4" />
              Undang Staff
            </Button>
          ) : undefined
        }
      />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Daftar staff</CardTitle>
            <p className="text-sm text-muted-foreground">
              {staff.length} user · mode {source === "api" ? "database" : "demo fallback"}
            </p>
          </div>
          <ShieldCheck className="size-5 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          {currentRole && !canManageStaff ? (
            <div className="mb-4 rounded-2xl border border-border bg-secondary/70 p-4 text-sm text-muted-foreground">
              Akses staff bersifat read-only. Hanya ADMIN, OWNER, dan MANAGER yang bisa menambah, mengedit, atau menghapus staff.
            </div>
          ) : null}
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-2xl bg-secondary" />
              ))}
            </div>
          ) : (
            <>
              <div className="space-y-3 md:hidden">
                {staff.map((person) => (
                  <StaffMobileCard
                    key={person.id}
                    person={person}
                    canManageStaff={canManageStaff}
                    canManagePerson={canManagePerson(person)}
                    onEdit={() => openEdit(person)}
                    onDelete={() => requestReauth(() => setDeleteTarget(person))}
                    onReset2fa={() => requestReauth(() => setReset2faTarget(person))}
                  />
                ))}
              </div>

              <div className="hidden md:block">
                <DataTable>
                  <THead>
                    <TR>
                      <TH>Nama</TH>
                      <TH>Email</TH>
                      <TH>WhatsApp</TH>
                      <TH>Role</TH>
                      <TH>2FA</TH>
                      <TH>Status</TH>
                      {canManageStaff ? <TH className="text-right">Aksi</TH> : null}
                    </TR>
                  </THead>
                  <TBody>
                    {staff.map((person) => {
                      const canManageThisPerson = canManagePerson(person);

                      return (
                        <TR key={person.id}>
                          <TD className="font-semibold">
                            <span className="block">{person.name}</span>
                            {isProtectedAdmin(person) ? (
                              <span className="mt-1 block text-xs font-medium text-muted-foreground">Admin sistem dilindungi.</span>
                            ) : null}
                          </TD>
                          <TD>{person.email}</TD>
                          <TD>{person.whatsappPhone ? <WhatsappPill value={person.whatsappPhone} /> : <span className="text-muted-foreground">Belum diisi</span>}</TD>
                          <TD>{roleLabel(person.role)}</TD>
                          <TD>
                            <TwoFactorBadge enabled={Boolean(person.twoFactorEnabled)} />
                          </TD>
                          <TD>
                            <StaffStatusBadge active={person.isActive} />
                          </TD>
                          {canManageStaff ? (
                            <TD>
                              <div className="flex flex-wrap justify-end gap-2">
                                <Button variant="outline" size="sm" disabled={!canManageThisPerson} onClick={() => openEdit(person)}>
                                  Edit
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={!canManageThisPerson}
                                  onClick={() => requestReauth(() => setReset2faTarget(person))}
                                >
                                  <KeyRound className="size-4" />
                                  Reset 2FA
                                </Button>
                                <Button
                                  variant="destructive"
                                  size="sm"
                                  disabled={!canManageThisPerson}
                                  onClick={() => requestReauth(() => setDeleteTarget(person))}
                                >
                                  <Trash2 className="size-4" />
                                  Hapus
                                </Button>
                              </div>
                            </TD>
                          ) : null}
                        </TR>
                      );
                    })}
                  </TBody>
                </DataTable>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        title={editing ? "Edit staff" : "Undang staff"}
        description="Owner dan Manager dapat membuat staff langsung untuk MVP. Email asli belum dikirim otomatis."
        onClose={() => setModalOpen(false)}
      >
        <form className="space-y-4 p-4 sm:p-5" onSubmit={submitStaff}>
          <Field label="Nama staff" value={form.name} onChange={(value) => setForm((current) => ({ ...current, name: value }))} />
          <Field
            label="Email"
            type="email"
            value={form.email}
            onChange={(value) => setForm((current) => ({ ...current, email: value }))}
          />
          <FormField label="Nomor WhatsApp staff" helper="Dipakai OpenClaw untuk mencocokkan staff. Verifikasi absensi tetap memakai face descriptor dari foto selfie.">
            <PremiumInput
              type="tel"
              value={form.whatsappPhone}
              onChange={(event) => setForm((current) => ({ ...current, whatsappPhone: event.target.value }))}
              placeholder="62812..."
            />
          </FormField>
          <FormField label="Role">
            <PremiumSelect
              value={form.role}
              onChange={(role) => setForm((current) => ({ ...current, role: role as StaffRole }))}
              options={availableRoles.map((role) => ({ value: role, label: roleLabel(role) }))}
            />
          </FormField>
          <Field
            label="Password sementara opsional"
            type="text"
            value={form.password}
            onChange={(value) => setForm((current) => ({ ...current, password: value }))}
          />
          <FormFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Menyimpan..." : editing ? "Simpan staff" : "Buat staff"}
            </Button>
          </FormFooter>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title="Hapus staff?"
        description="Staff akan dinonaktifkan dari outlet ini dan tidak dapat memakai akses dashboard."
        onClose={() => setDeleteTarget(null)}
      >
        <div className="flex flex-col-reverse gap-2 p-4 sm:flex-row sm:justify-end sm:p-5">
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>
            Batal
          </Button>
          <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
            {deleting ? "Menghapus..." : "Hapus staff"}
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(reset2faTarget)}
        title="Reset 2FA staff?"
        description="Secret dan recovery code lama akan dihapus. User wajib setup 2FA ulang saat login berikutnya."
        onClose={() => setReset2faTarget(null)}
      >
        <div className="flex flex-col-reverse gap-2 p-4 sm:flex-row sm:justify-end sm:p-5">
          <Button variant="outline" onClick={() => setReset2faTarget(null)}>
            Batal
          </Button>
          <Button onClick={confirmReset2fa} disabled={resetting2fa}>
            <KeyRound className="size-4" />
            {resetting2fa ? "Mereset..." : "Reset 2FA"}
          </Button>
        </div>
      </Modal>
      <ReauthDialog
        open={reauthOpen}
        onCancel={() => {
          setReauthOpen(false);
          setReauthAfter(null);
        }}
        onVerified={() => {
          setReauthOpen(false);
          reauthAfter?.();
          setReauthAfter(null);
        }}
      />
    </>
  );

  function requestReauth(action: () => void) {
    if (hasFreshReauth()) {
      action();
      return;
    }
    setReauthAfter(() => action);
    setReauthOpen(true);
  }

  function canManagePerson(person: StaffMember) {
    if (!canManageStaff) return false;
    if (isProtectedAdmin(person)) return false;
    if (currentRole === "MANAGER") return person.role !== "OWNER" && person.role !== "ADMIN";
    return true;
  }
}

function StaffMobileCard({
  person,
  canManageStaff,
  canManagePerson,
  onEdit,
  onDelete,
  onReset2fa
}: {
  person: StaffMember;
  canManageStaff: boolean;
  canManagePerson: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onReset2fa: () => void;
}) {
  return (
    <article className="rounded-2xl border border-border bg-background/62 p-3 shadow-soft dark:bg-background/34">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{person.name}</h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{person.email}</p>
        </div>
        <StaffStatusBadge active={person.isActive} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge variant="outline">{roleLabel(person.role)}</Badge>
        {person.whatsappPhone ? <WhatsappPill value={person.whatsappPhone} /> : null}
        <TwoFactorBadge enabled={Boolean(person.twoFactorEnabled)} />
        {!canManagePerson && canManageStaff ? <Badge variant="secondary">Terkunci</Badge> : null}
      </div>
      {isProtectedAdmin(person) ? (
        <p className="mt-2 text-xs font-medium text-muted-foreground">Admin sistem dilindungi.</p>
      ) : null}
      {canManageStaff ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <Button variant="outline" size="sm" disabled={!canManagePerson} onClick={onEdit}>
            Edit
          </Button>
          <Button variant="outline" size="sm" disabled={!canManagePerson} onClick={onReset2fa}>
            <KeyRound className="size-4" />
            Reset 2FA
          </Button>
          <Button variant="destructive" size="sm" disabled={!canManagePerson} onClick={onDelete}>
            <Trash2 className="size-4" />
            Hapus
          </Button>
        </div>
      ) : null}
    </article>
  );
}

function StaffStatusBadge({ active }: { active: boolean }) {
  return <Badge variant={active ? "success" : "secondary"}>{active ? "Aktif" : "Nonaktif"}</Badge>;
}

function WhatsappPill({ value }: { value: string }) {
  return (
    <Badge variant="outline" className="gap-1.5">
      <Smartphone className="size-3.5" />
      {value}
    </Badge>
  );
}

function TwoFactorBadge({ enabled }: { enabled: boolean }) {
  return <Badge variant={enabled ? "success" : "secondary"}>{enabled ? "2FA aktif" : "Belum setup"}</Badge>;
}

function isProtectedAdmin(person: StaffMember) {
  return Boolean(person.isProtectedSystemAdmin || person.role === "ADMIN" || person.email.toLowerCase() === "admin@outletmu.test");
}

function roleLabel(role: StaffRole) {
  return role === "ADMIN" ? "Admin Sistem" : role;
}

function Field({
  label,
  value,
  onChange,
  type = "text"
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <FormField label={label}>
      <PremiumInput type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </FormField>
  );
}
