import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="page-canvas flex min-h-screen flex-col" aria-busy="true">
      <span className="sr-only" role="status">
        Loading your orders
      </span>
      <div className="flex-1 px-4 pb-16 pt-24 sm:px-6 sm:pt-28">
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="flex items-center justify-between gap-4">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-5 w-20" />
          </div>
          <div className="gold-rule" aria-hidden="true" />
          {[0, 1].map((i) => (
            <div
              key={i}
              className="space-y-3 rounded-2xl border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <Skeleton className="h-6 w-32" />
                  <Skeleton className="h-4 w-24" />
                </div>
                <Skeleton className="h-6 w-20" />
              </div>
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
