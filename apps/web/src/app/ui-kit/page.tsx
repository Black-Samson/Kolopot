import type { Metadata } from "next";

import { UiKitDemo } from "./ui-kit-demo";

export const metadata: Metadata = { title: "Kolopot — UI practice page" };

/*
  UI practice page: one place to see every UI tool working together.
  Everything here is DEMO DATA — no wallet, no chain, no CoinGecko calls.
  Delete this route before submission (or keep it unlinked).
*/
export default function UiKitPage() {
  return <UiKitDemo />;
}
