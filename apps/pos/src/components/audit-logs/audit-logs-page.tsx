"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCcw, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import type { AuditLog } from "@/types/outletmu";

type AuditLogResponse = {
  logs?: AuditLog[];
  message?: string;
  error?: string;
};

export function AuditLogsPage() {
  const toast = useToast();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/audit-logs", { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as AuditLogResponse;

      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/audit-logs";
        return;
      }

      if (!response.ok || !data.logs) {
        toast.error("Audit log gagal dimuat", data.message ?? data.error ?? "Coba refresh halaman.");
        return;
      }

      setLogs(data.logs);
    } catch {
      toast.error("Audit log gagal dimuat", "API belum bisa diakses.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Audit log operasional</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">Catatan action penting seperti void, stock movement, staff, dan settings.</p>
        </div>
        <Button variant="outline" size="icon" aria-label="Refresh audit log" onClick={loadLogs} disabled={loading}>
          <RefreshCcw className="size-4" />
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <SkeletonRows />
        ) : logs.length ? (
          <>
            <div className="space-y-3 md:hidden">
              {logs.map((log) => (
                <AuditLogMobileCard key={log.id} log={log} />
              ))}
            </div>
            <div className="hidden md:block">
              <DataTable>
                <THead>
                  <TR>
                    <TH>Waktu</TH>
                    <TH>User</TH>
                    <TH>Action</TH>
                    <TH>Entity</TH>
                    <TH>Pesan</TH>
                  </TR>
                </THead>
                <TBody>
                  {logs.map((log) => (
                    <TR key={log.id}>
                      <TD className="text-sm">{formatDateTime(log.createdAt)}</TD>
                      <TD>{log.userName}</TD>
                      <TD>
                        <Badge variant="outline">{formatAction(log.action)}</Badge>
                      </TD>
                      <TD>
                        <p className="font-semibold">{log.entityType}</p>
                        {log.entityId ? <p className="text-xs text-muted-foreground">{log.entityId.slice(0, 12)}</p> : null}
                      </TD>
                      <TD className="text-sm text-muted-foreground">{log.message ?? "-"}</TD>
                    </TR>
                  ))}
                </TBody>
              </DataTable>
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-border bg-background/60 p-8 text-center">
            <ShieldCheck className="mx-auto size-9 text-muted-foreground" />
            <p className="mt-3 font-semibold">Belum ada audit log</p>
            <p className="mt-1 text-sm text-muted-foreground">Action penting baru akan tercatat setelah dilakukan.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AuditLogMobileCard({ log }: { log: AuditLog }) {
  return (
    <article className="rounded-2xl border border-border bg-background/62 p-3 shadow-soft dark:bg-background/34">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{log.entityType}</h3>
          {log.entityId ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{log.entityId.slice(0, 12)}</p> : null}
        </div>
        <Badge variant="outline" className="shrink-0">
          {formatAction(log.action)}
        </Badge>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <InfoPill label="Waktu" value={formatDateTime(log.createdAt)} />
        <InfoPill label="User" value={log.userName ?? "System"} />
      </div>
      {log.message ? (
        <p className="mt-3 rounded-xl bg-secondary/70 px-3 py-2 text-xs leading-5 text-muted-foreground">{log.message}</p>
      ) : null}
    </article>
  );
}

function InfoPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-secondary/70 px-3 py-2">
      <p className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate font-semibold">{value}</p>
    </div>
  );
}

function SkeletonRows() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="h-16 animate-pulse rounded-2xl bg-secondary" />
      ))}
    </div>
  );
}

function formatAction(action: string) {
  return action.replaceAll("_", " ");
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    hour12: false
  }).format(new Date(value));
}
