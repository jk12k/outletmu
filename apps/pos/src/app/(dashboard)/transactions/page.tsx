import { PageHeader } from "@/components/dashboard/page-header";
import { TransactionsPage } from "@/components/transactions/transactions-page";

export default function TransactionsRoutePage() {
  return (
    <>
      <PageHeader
        eyebrow="Operasional"
        title="Riwayat Transaksi"
        description="Daftar transaksi paid/final, detail item, print ulang struk, dan void transaksi untuk owner/manager."
      />
      <TransactionsPage />
    </>
  );
}
