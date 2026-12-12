import { PageShell } from "@/components/kolopot/page-shell";
import { MyCircles } from "./my-circles";

export const metadata = { title: "My circles · Kolopot" };

export default function MePage() {
  return (
    <PageShell width="wide" title="My circles" subtitle="Circles this wallet started or joined, read from Solana.">
      <MyCircles />
    </PageShell>
  );
}
