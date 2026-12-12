import { botUsername } from "@/lib/server/web-url";
import { Suspense } from "react";
import { PageShell } from "@/components/kolopot/page-shell";
import { PayCircle } from "./pay-circle";

export const metadata = { title: "Pay your share · Kolopot" };

export default function PayPage() {
  return (
    <PageShell width="wide" title="Pay your share" subtitle="The money goes into the circle's vault on Solana, not to a person.">
      <Suspense>
        <PayCircle botUsername={botUsername()} />
      </Suspense>
    </PageShell>
  );
}
