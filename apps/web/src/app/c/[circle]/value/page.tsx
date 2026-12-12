import { Suspense } from "react";
import { PageShell } from "@/components/kolopot/page-shell";
import { ValueCard, ValueSkeleton } from "./value-card";

export const metadata = { title: "Your pot in dollars and naira · Kolopot" };

export default function ValuePage({ params }: PageProps<"/c/[circle]/value">) {
  return (
    <PageShell width="wide" title="Your pot in dollars and naira">
      <Suspense fallback={<ValueSkeleton />}>
        <ValueCard params={params} />
      </Suspense>
    </PageShell>
  );
}
