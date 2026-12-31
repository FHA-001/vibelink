import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="page-canvas flex min-h-screen flex-col pb-24" aria-busy="true">
      <span className="sr-only" role="status">
        Loading your card
      </span>
      <div className="flex-1 px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-lg space-y-4">
          <Skeleton className="h-[34rem] w-full rounded-3xl" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
          <div className="gold-rule" aria-hidden="true" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
