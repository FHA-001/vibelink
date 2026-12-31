import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="page-canvas min-h-screen" aria-busy="true">
      <span className="sr-only" role="status">
        Loading admin
      </span>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-10 w-28 rounded-xl" />
        </div>
        <div className="gold-rule" aria-hidden="true" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="space-y-2 rounded-2xl border border-border bg-card p-4"
            >
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-8 w-16" />
            </div>
          ))}
        </div>
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-11 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
