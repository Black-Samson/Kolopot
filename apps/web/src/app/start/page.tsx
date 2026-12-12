import { isCngnConfigured } from "@kolopot/core";
import { PageShell } from "@/components/kolopot/page-shell";
import { botUsername } from "@/lib/server/web-url";
import { StartCircle } from "./start-circle";

export const metadata = { title: "Start a circle · Kolopot" };

export default function StartPage() {
  return (
    <PageShell width="wide" title="Start a circle" subtitle="No Telegram needed. Connect a wallet, set the amount, then share the invite link.">
      <StartCircle botUsername={botUsername()} cngnEnabled={isCngnConfigured()} />
    </PageShell>
  );
}
