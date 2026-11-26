"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Mail, Phone, Search, Trash2, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PremiumInput } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { DataTable, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { PageHeader } from "@/components/dashboard/page-header";
import { cn, formatCurrency } from "@/lib/utils";

type CustomerMember = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  balance: number;
  orderCount?: number;
  ledgerCount?: number;
  topUpCount?: number;
  createdAt?: string;
};

type MembersResponse = {
  error?: string;
  message?: string;
  members?: CustomerMember[];
};

type DeleteMemberResponse = {
  action?: "deleted" | "deactivated";
  error?: string;
  message?: string;
};

type SessionResponse = {
  user?: {
    role?: string | null;
  } | null;
};

export function MemberManagement() {
  const toast = useToast();
  const [members, setMembers] = useState<CustomerMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [detailMember, setDetailMember] = useState<CustomerMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerMember | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [canManageMembers, setCanManageMembers] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);

    try {
      const trimmedQuery = query.trim();
      const params = trimmedQuery.length >= 2 ? `?q=${encodeURIComponent(trimmedQuery)}` : "";
      const response = await fetch(`/api/members${params}`, { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as MembersResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/members";
        return;
      }

      if (!response.ok || !Array.isArray(data.members)) {
        toast.error("Member gagal dimuat", data.error ?? data.message ?? "Database belum aktif.");
        setMembers([]);
        return;
      }

      setMembers(data.members);
    } catch {
      toast.error("Member gagal dimuat", "API belum bisa diakses.");
      setMembers([]);
    } finally {
      setLoading(false);
    }
  }, [query, toast]);

  useEffect(() => {
    let active = true;

    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json() as Promise<SessionResponse>)
      .then((data) => {
        if (!active) return;
        const role = data.user?.role;
        setCanManageMembers(role === "ADMIN" || role === "OWNER" || role === "MANAGER");
      })
      .catch(() => {
        if (active) setCanManageMembers(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void loadMembers();
    }, 400);

    return () => window.clearTimeout(timeout);
  }, [loadMembers]);

  const totals = useMemo(
    () => ({
      memberCount: members.length,
      balanceTotal: members.reduce((sum, member) => sum + member.balance, 0),
      ledgerCount: members.reduce((sum, member) => sum + (member.ledgerCount ?? 0), 0)
    }),
    [members]
  );

  const confirmDeleteMember = async () => {
    if (!deleteTarget) return;

    setDeleting(true);
    try {
      const response = await fetch(`/api/members/${deleteTarget.id}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as DeleteMemberResponse;

      if (!response.ok) {
        toast.error("Member gagal diproses", data.error ?? data.message ?? "Coba lagi.");
        return;
      }

      toast.success(data.action === "deleted" ? "Member dihapus" : "Member dinonaktifkan");
      setDeleteTarget(null);
      await loadMembers();
    } catch {
      toast.error("Member gagal diproses", "API belum bisa diakses.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Customer member"
        title="Member"
        description="Kelola member pelanggan dan saldo internal outlet."
      />

      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <Metric title="Member aktif" value={`${totals.memberCount}`} />
        <Metric title="Total Saldo Member" value={formatCurrency(totals.balanceTotal)} />
        <Metric title="Mutasi saldo" value={`${totals.ledgerCount}`} />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Daftar member</CardTitle>
            <p className="text-sm text-muted-foreground">Top Up Saldo dimulai oleh member dari menu pelanggan via QRIS Demo.</p>
          </div>
          <label className="relative block w-full sm:max-w-xs" htmlFor="member-search">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <PremiumInput
              id="member-search"
              className="pl-10"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama, email, nomor HP..."
            />
          </label>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="h-16 animate-pulse rounded-2xl bg-secondary" />
              ))}
            </div>
          ) : members.length ? (
            <>
              <div className="space-y-3 md:hidden">
                {members.map((member) => (
                  <MemberMobileCard
                    key={member.id}
                    member={member}
                    canManage={canManageMembers}
                    onDetail={() => setDetailMember(member)}
                    onDelete={() => setDeleteTarget(member)}
                  />
                ))}
              </div>
              <div className="hidden md:block">
                <DataTable>
                  <THead>
                    <TR>
                      <TH>Member</TH>
                      <TH>Kontak</TH>
                      <TH>Order</TH>
                      <TH className="text-right">Saldo Member</TH>
                      <TH className="text-right">Aksi</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {members.map((member) => (
                      <TR key={member.id}>
                        <TD>
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                              <UserRound className="size-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{member.name}</p>
                              <p className="mt-0.5 truncate text-xs text-muted-foreground">ID {member.id}</p>
                            </div>
                          </div>
                        </TD>
                        <TD>
                          <ContactLine icon={Mail} value={member.email ?? "-"} />
                          <ContactLine icon={Phone} value={member.phone ?? "-"} />
                        </TD>
                        <TD>{member.orderCount ?? 0}</TD>
                        <TD className="text-right font-semibold tabular-nums">{formatCurrency(member.balance)}</TD>
                        <TD className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => setDetailMember(member)}>
                              <Eye className="size-4" />
                              Detail
                            </Button>
                            {canManageMembers ? (
                              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(member)}>
                                <Trash2 className="size-4" />
                                Nonaktifkan
                              </Button>
                            ) : null}
                          </div>
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </DataTable>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-background/52 p-6 text-center">
              <p className="font-semibold">Belum ada member</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Member akan muncul setelah pelanggan daftar atau masuk dari menu QR.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(detailMember)}
        title="Detail member"
        description="Ringkasan data member aktif outlet."
        onClose={() => setDetailMember(null)}
      >
        {detailMember ? (
          <div className="grid gap-3 p-5 sm:grid-cols-2">
            <DetailItem label="Nama" value={detailMember.name} />
            <DetailItem label="Status" value="Aktif" badge />
            <DetailItem label="Email" value={detailMember.email ?? "-"} />
            <DetailItem label="Nomor HP" value={detailMember.phone ?? "-"} />
            <DetailItem label="Saldo Member" value={formatCurrency(detailMember.balance)} />
            <DetailItem label="Order" value={`${detailMember.orderCount ?? 0}`} />
            <DetailItem label="Mutasi saldo" value={`${detailMember.ledgerCount ?? 0}`} />
            <DetailItem label="Top up" value={`${detailMember.topUpCount ?? 0}`} />
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Nonaktifkan member ini?"
        description="Member tidak akan bisa digunakan untuk login/checkout sebagai member, tetapi riwayat transaksi tetap disimpan."
        confirmLabel="Nonaktifkan / Hapus"
        variant="danger"
        isLoading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDeleteMember}
      >
        {deleteTarget ? (
          <div className="space-y-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">{deleteTarget.name}</p>
                <p className="mt-1 truncate text-muted-foreground">{deleteTarget.email ?? deleteTarget.phone ?? "-"}</p>
              </div>
              <Badge variant={deleteTarget.balance > 0 ? "warning" : "outline"}>{formatCurrency(deleteTarget.balance)}</Badge>
            </div>
            <p className="leading-6 text-muted-foreground">
              Jika member punya saldo, sistem akan menolak. Jika punya transaksi/order/ledger, sistem hanya menonaktifkan.
            </p>
          </div>
        ) : null}
      </ConfirmDialog>
    </>
  );
}

function MemberMobileCard({
  member,
  canManage,
  onDetail,
  onDelete
}: {
  member: CustomerMember;
  canManage: boolean;
  onDetail: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="rounded-2xl border border-border bg-background/62 p-3 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{member.name}</h3>
          <p className="mt-1 truncate text-xs text-muted-foreground">{member.email ?? member.phone ?? "-"}</p>
        </div>
        <Badge variant="outline">{member.orderCount ?? 0} order</Badge>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Saldo Member</p>
          <p className="mt-0.5 font-semibold tabular-nums">{formatCurrency(member.balance)}</p>
        </div>
        <Badge variant="outline">Aktif</Badge>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Button variant="outline" size="sm" onClick={onDetail}>
          <Eye className="size-4" />
          Detail
        </Button>
        {canManage ? (
          <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={onDelete}>
            <Trash2 className="size-4" />
            Nonaktifkan
          </Button>
        ) : null}
      </div>
    </article>
  );
}

function Metric({ title, value }: { title: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4 sm:p-5">
        <p className="text-sm font-semibold text-muted-foreground">{title}</p>
        <p className="mt-2 text-2xl font-semibold tracking-normal tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function ContactLine({ icon: Icon, value }: { icon: typeof Mail; value: string }) {
  return (
    <p className={cn("flex max-w-xs items-center gap-2 text-sm", value === "-" ? "text-muted-foreground" : "")}>
      <Icon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{value}</span>
    </p>
  );
}

function DetailItem({ label, value, badge = false }: { label: string; value: string; badge?: boolean }) {
  return (
    <div className="rounded-2xl border border-border bg-background/72 p-3">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      {badge ? (
        <Badge variant="success" className="mt-2">
          {value}
        </Badge>
      ) : (
        <p className="mt-2 break-words text-sm font-semibold">{value}</p>
      )}
    </div>
  );
}
