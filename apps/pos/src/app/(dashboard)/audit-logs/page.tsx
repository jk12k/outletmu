import { PageHeader } from "@/components/dashboard/page-header";
import { AuditLogsPage } from "@/components/audit-logs/audit-logs-page";

export default function AuditLogsRoutePage() {
  return (
    <>
      <PageHeader
        eyebrow="Keamanan"
        title="Audit Log"
        description="Riwayat action sensitif untuk membantu pelacakan operasional outlet."
      />
      <AuditLogsPage />
    </>
  );
}
