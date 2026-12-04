import { botUsername } from "@/lib/server/web-url";
import { Suspense } from "react";
import { PageShell } from "@/components/kolopot/page-shell";
import { CreateCircle } from "./create-circle";

export const metadata = { title: "Create your circle · Kolopot" };

export default function CreatePage() {
  return (
    <PageShell title="Create your circle">
      <Suspense>
        <CreateCircle botUsername={botUsername()} />
      </Suspense>
    </PageShell>
  );
}
