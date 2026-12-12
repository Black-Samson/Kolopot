import { botUsername } from "@/lib/server/web-url";
import { Suspense } from "react";
import { PageShell } from "@/components/kolopot/page-shell";
import { JoinCircle } from "./join-circle";

export const metadata = { title: "Join the circle · Kolopot" };

export default function JoinPage() {
  return (
    <PageShell width="wide" title="Join the circle">
      <Suspense>
        <JoinCircle botUsername={botUsername()} />
      </Suspense>
    </PageShell>
  );
}
