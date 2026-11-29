import { Skeleton } from "@/components/ui/States";

export default function Loading() {
  return (
    <div className="mx-auto grid max-w-6xl gap-4 px-4 py-10" aria-busy="true">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <Skeleton className="mt-6 h-40 w-full" />
    </div>
  );
}
