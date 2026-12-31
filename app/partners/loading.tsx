import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex min-h-screen flex-col bg-background" aria-busy="true">
      <span className="sr-only" role="status">
        Loading partners
      </span>
      <div className="flex-1 px-4 pb-16 pt-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl space-y-4 text-center">
          <Skeleton className="mx-auto h-10 w-full max-w-xl" />
          <Skeleton className="mx-auto h-10 w-full max-w-md" />
          <Skeleton className="mx-auto h-5 w-full max-w-lg" />
        </div>
        <div className="gold-rule mx-auto mt-10 max-w-5xl" aria-hidden="true" />
        <div className="mx-auto mt-10 grid max-w-5xl gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="space-y-3 rounded-3xl border border-border bg-card p-6"
            >
              <Skeleton className="size-12 rounded-full" />
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
