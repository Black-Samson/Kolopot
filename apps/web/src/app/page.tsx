import { ShieldCheck } from "lucide-react";

// Placeholder landing page. The real one is built in Prompt 10.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <ShieldCheck className="size-6" />
      </div>
      <h1 className="text-3xl font-bold tracking-tight">Kolopot</h1>
      <p className="text-muted-foreground">
        Ajo savings circles run from your group chat. The pot sits in a Solana program, not with a
        collector.
      </p>
    </main>
  );
}
