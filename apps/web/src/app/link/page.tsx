import { botUsername } from "@/lib/server/web-url";
import { Suspense } from "react";
import { PageShell } from "@/components/kolopot/page-shell";
import { LinkWallet } from "./link-wallet";

export const metadata = { title: "Link your wallet · Kolopot" };

export default function LinkPage() {
  return (
    <PageShell title="Link your wallet">
      <Suspense>
        <LinkWallet botUsername={botUsername()} />
      </Suspense>
    </PageShell>
  );
}
