import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="page-canvas flex min-h-screen flex-col" aria-busy="true">
      <span className="sr-only" role="status">
        Loading checkout
      </span>
      <div className="flex-1 px-4 pb-16 pt-24 sm:px-6 sm:pt-28">
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="space-y-2">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-4 w-full max-w-md" />
          </div>
          <div className="gold-rule" aria-hidden="true" />
          <Skeleton className="h-10 w-full rounded-xl" />
          {[0, 1].map((i) => (
            <div
              key={i}
              className="space-y-4 rounded-2xl border border-border bg-card p-4"
            >
              <Skeleton className="h-6 w-28" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Skeleton className="h-11 w-full rounded-xl" />
                <Skeleton className="h-11 w-full rounded-xl" />
              </div>
              <Skeleton className="h-11 w-full rounded-xl" />
            </div>
          ))}
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
