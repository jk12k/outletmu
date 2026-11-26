export default function DashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="skeleton h-4 w-28 rounded-full" />
          <div className="skeleton h-8 w-56 rounded-xl" />
          <div className="skeleton h-4 w-80 max-w-[70vw] rounded-full" />
        </div>
        <div className="skeleton h-11 w-32 rounded-2xl" />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="skeleton h-28 rounded-2xl" />
        <div className="skeleton h-28 rounded-2xl" />
        <div className="skeleton h-28 rounded-2xl" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="rounded-2xl border border-border bg-card p-3 shadow-soft">
              <div className="skeleton aspect-[16/10] rounded-xl" />
              <div className="mt-3 space-y-2">
                <div className="skeleton h-4 w-3/4 rounded-full" />
                <div className="skeleton h-4 w-1/2 rounded-full" />
              </div>
            </div>
          ))}
        </div>
        <div className="skeleton h-80 rounded-2xl" />
      </div>
    </div>
  );
}
