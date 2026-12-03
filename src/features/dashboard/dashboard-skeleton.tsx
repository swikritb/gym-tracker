export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <div className="mb-8">
        <div className="skeleton mb-4 h-3 w-48" />
        <div className="skeleton h-12 w-64" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
        <div className="card p-6 md:col-span-12 lg:col-span-8">
          <div className="skeleton mb-6 h-6 w-40" />
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 border-b border-line py-4">
              <div className="skeleton size-11 rounded-full!" />
              <div className="flex-1">
                <div className="skeleton mb-2 h-4 w-40" />
                <div className="skeleton h-3 w-56" />
              </div>
            </div>
          ))}
        </div>
        <div className="card p-6 md:col-span-12 lg:col-span-4">
          <div className="skeleton mb-6 h-6 w-24" />
          <div className="skeleton h-24 w-32" />
        </div>
      </div>
    </div>
  );
}
