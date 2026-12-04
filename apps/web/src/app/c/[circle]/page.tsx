import { Suspense } from "react";
import { PageShell } from "@/components/kolopot/page-shell";
import { CircleOverview } from "./circle-overview";

export const metadata = { title: "Circle · Kolopot" };

// Minimal overview until the full dashboard (Prompt 9).
export default function CirclePage() {
  return (
    <PageShell title="Your circle">
      <Suspense>
        <CircleOverview />
      </Suspense>
    </PageShell>
  );
}
