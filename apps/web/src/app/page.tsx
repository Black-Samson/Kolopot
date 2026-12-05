import { HandCoins, Send, ShieldCheck, Users, Wallet, type LucideIcon } from "lucide-react";
import { COINGECKO_ATTRIBUTION } from "@kolopot/core";
import { Faq } from "@/components/kolopot/faq";
import { Brand } from "@/components/kolopot/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { botUsername } from "@/lib/server/web-url";

const STEPS: { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: Users, title: "Start a circle in your group", text: "Send /newcircle. Pick the amount in naira, how many people, weekly or monthly." },
  { Icon: Wallet, title: "Everyone pays their share", text: "From their own wallet. The bot shows who has paid and who it's waiting on." },
  { Icon: HandCoins, title: "The pot goes to this round's member", text: "In the order people joined. Then the next round starts." },
];

/** Landing page: the problem, how it works in 3 steps, the FAQ, and the way in (the bot). */
export default function Home() {
  const bot = botUsername();
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <Brand />

      <section className="flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-bold leading-tight">Your Ajo, without the collector.</h1>
        <p className="leading-relaxed text-muted-foreground">
          In a normal Ajo one person holds everyone&apos;s money. With Kolopot the pot is locked in a program on Solana:
          no one can run off with it, and every payment can be checked.
        </p>
      </section>

      <section aria-labelledby="how" className="flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-xs">
        <h2 id="how" className="text-sm font-semibold text-muted-foreground">
          How it works
        </h2>
        <ol className="flex flex-col gap-4">
          {STEPS.map(({ Icon, title, text }, i) => (
            <li key={title} className="flex items-start gap-3">
              <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon className="size-5" aria-hidden />
                <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-accent font-heading text-[0.7rem] font-bold text-accent-foreground">
                  {i + 1}
                </span>
              </span>
              <span className="flex flex-col">
                <span className="font-semibold leading-snug">{title}</span>
                <span className="text-sm leading-snug text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <Faq />

      <div className="mt-auto flex flex-col gap-3">
        {bot ? (
          <a href={`https://t.me/${bot}`} className={buttonVariants({ size: "lg" })}>
            <Send aria-hidden /> Open the bot
          </a>
        ) : null}
        <p className="flex items-start justify-center gap-1.5 text-center text-xs leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Test version on Solana devnet. ₦ values:{" "}
            <a href={COINGECKO_ATTRIBUTION.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
              {COINGECKO_ATTRIBUTION.text}
            </a>
          </span>
        </p>
      </div>
    </main>
  );
}
