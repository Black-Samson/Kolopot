import { Suspense } from "react";
import { PageShell } from "@/components/kolopot/page-shell";
import { CircleDashboard, DashboardSkeleton } from "./dashboard";

export const metadata = { title: "Circle · Kolopot" };

// Public, read-only circle dashboard. Server-rendered from the chain (+ names and the ₦ rate);
// no wallet needed. The params are request data, so everything streams inside Suspense.
export default function CirclePage({ params }: PageProps<"/c/[circle]">) {
  return (
    <PageShell width="wide">
      <Suspense fallback={<DashboardSkeleton />}>
        <CircleDashboard params={params} />
      </Suspense>
    </PageShell>
  );
}
