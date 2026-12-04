"use client";

import { useParams } from "next/navigation";
import { Members, TestTokenNote } from "@/components/kolopot/members";
import { Money, RateNote } from "@/components/kolopot/money";
import { Notice } from "@/components/kolopot/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { useCircle } from "@/lib/client/use-circle";

export function CircleOverview() {
  const { circle: address } = useParams<{ circle: string }>();
  const { data, error } = useCircle(address, 10_000);
  if (error && !data) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-muted-foreground">Loading the circle…</p>;
  const c = data.circle;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
        <p className="text-lg font-semibold">{data.name ?? "Savings circle"}</p>
        <p className="text-sm text-muted-foreground">
          {c.status === "open"
            ? `Waiting for members: ${c.members.length} of ${c.maxMembers} seats taken`
            : c.status === "active"
              ? `Round ${c.currentRound + 1} of ${c.totalRounds}`
              : "Finished: every member has had their turn"}
        </p>
        <Money base={c.potSize} rate={data.rate} />
        <RateNote rate={data.rate} />
        {data.testToken ? <TestTokenNote /> : null}
      </div>
      <Members circle={c} />
      {c.status === "open" ? (
        <a href={`/c/${address}/join`} className={buttonVariants({ size: "lg" })}>
          Take a seat
        </a>
      ) : c.status === "active" ? (
        <a href={`/c/${address}/pay`} className={buttonVariants({ size: "lg" })}>
          Pay my share
        </a>
      ) : null}
    </div>
  );
}
