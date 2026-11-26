import { PageHeader } from "@/components/dashboard/page-header";
import { ReportCharts } from "@/components/reports/report-charts";

export default function ReportsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Analytics"
        title="Reports"
        description="Laporan omzet, transaksi, order per jam, dan produk terlaris dari data order dan transaksi outlet."
      />
      <ReportCharts />
    </>
  );
}
