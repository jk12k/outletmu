import { PageHeader } from "@/components/dashboard/page-header";
import { ExpensesPage } from "@/components/expenses/expenses-page";

export default function ExpensesRoutePage() {
  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title="Pengeluaran Operasional"
        description="Catat biaya operasional outlet untuk menghitung laba bersih dengan lebih akurat."
      />
      <ExpensesPage />
    </>
  );
}
