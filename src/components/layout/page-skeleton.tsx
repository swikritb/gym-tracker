export function PageSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div aria-busy="true" aria-label={label}>
      <div className="skeleton mb-8 h-11 w-52" />
      <div className="card space-y-4 p-6">
        <div className="skeleton h-6 w-40" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-4 w-5/6" />
        <div className="skeleton h-40 w-full" />
      </div>
    </div>
  );
}
