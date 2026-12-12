import Link from "next/link";
import { Activity, Globe, HandCoins, Send, ShieldCheck, Users, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { COINGECKO_ATTRIBUTION } from "@kolopot/core";
import { Faq } from "@/components/kolopot/faq";
import { Brand } from "@/components/kolopot/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { DEMO_CIRCLE, DEMO_GROUP_URL } from "@/lib/demo";
import { botUsername } from "@/lib/server/web-url";

const GITHUB_URL = "https://github.com/Black-Samson/Kolopot";

const STEPS: { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: Users, title: "Start a circle", text: "On the web, or with /newcircle in your Telegram group. Pick the amount in naira, how many people, weekly or monthly." },
  { Icon: Wallet, title: "Everyone pays their share", text: "From their own wallet. Everyone sees who has paid and who it's waiting on." },
  { Icon: HandCoins, title: "The pot goes to this round's member", text: "In the order people joined. Then the next round starts." },
];

const Cmd = ({ children }: { children: ReactNode }) => (
  <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">{children}</code>
);

/** Landing page: hero → how it works → try it (+ judge guide) → FAQ → footer. */
export default function Home() {
  const bot = botUsername();
  const guide: ReactNode[] = [
    DEMO_GROUP_URL ? (
      <>Join the demo group.</>
    ) : (
      <>Add {bot ? `@${bot}` : "the bot"} to a Telegram group (a friend or a second account helps).</>
    ),
    <>
      Send <Cmd>/start</Cmd> to the bot in a private chat and link Phantom. In Phantom: Settings → Developer Settings →
      Testnet Mode → Solana Devnet.
    </>,
    <>
      Send <Cmd>/faucet</Cmd> for 100 free test USDC (plus a little test SOL for fees if your wallet has almost none).
    </>,
    <>
      In the group, send <Cmd>/join</Cmd> to take a seat, or <Cmd>/newcircle</Cmd> to start your own circle.
    </>,
    <>
      Once every seat is taken, send <Cmd>/pay</Cmd>. The group sees each payment, and the pot is released when everyone
      has paid.
    </>,
  ];

  const webGuide: ReactNode[] = [
    <>
      Install Phantom and switch it to devnet: Settings → Developer Settings → Testnet Mode → Solana Devnet.
    </>,
    <>
      Tap <b className="text-foreground">Start on the web</b>, connect Phantom and tap <b className="text-foreground">Get 100 test USDC</b>.
    </>,
    <>Create a circle, then open the invite link in a second wallet (or a second phone) to fill the seats.</>,
    <>Pay from each wallet, then release the pot. Everything is checked on Solana.</>,
  ];

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-10 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="flex flex-col gap-5">
        <Brand />
        <div className="flex flex-col gap-2">
          <h1 className="text-[1.75rem] font-bold leading-tight">Your Ajo, without the collector.</h1>
          <p className="leading-relaxed text-muted-foreground">
            In a normal Ajo one person holds everyone&apos;s money. With Kolopot the pot is locked in a program on Solana:
            no one can run off with it, and every payment can be checked.
          </p>
        </div>
      </header>

      <section aria-labelledby="how" className="flex flex-col gap-3">
        <h2 id="how" className="text-lg font-bold">
          How it works
        </h2>
        <ol className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs">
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

      <section aria-labelledby="try" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="try" className="text-lg font-bold">
            Try it
          </h2>
          <p className="text-sm text-muted-foreground">Free, on Solana devnet with test tokens.</p>
        </div>
        <div className="flex flex-col gap-2">
          <div className={bot ? "grid grid-cols-2 gap-2" : "flex flex-col"}>
            <Link href="/start" className={buttonVariants({ size: "lg" })}>
              <Globe aria-hidden /> Start on the web
            </Link>
            {bot ? (
              <a href={`https://t.me/${bot}`} className={buttonVariants({ size: "lg", variant: "outline" })}>
                <Send aria-hidden /> Open the bot
              </a>
            ) : null}
          </div>
          <Link href="/me" className={buttonVariants({ size: "lg", variant: "ghost" })}>
            <Wallet aria-hidden /> My circles
          </Link>
          {DEMO_GROUP_URL ? (
            <a href={DEMO_GROUP_URL} className={buttonVariants({ size: "lg", variant: "outline" })}>
              <UsersRound aria-hidden /> Join the demo group
            </a>
          ) : null}
          <Link href={`/c/${DEMO_CIRCLE}`} className={buttonVariants({ size: "lg", variant: "outline" })}>
            <Activity aria-hidden /> See a live circle
          </Link>
        </div>
        <div className="flex flex-col gap-2 pt-1">
          <h3 className="text-sm font-semibold">Judging? No Telegram needed</h3>
          <ol className="flex flex-col gap-2.5 text-sm leading-relaxed text-muted-foreground">
            {webGuide.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted font-heading text-xs font-bold text-foreground">
                  {i + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
          <h3 className="pt-3 text-sm font-semibold">Or the Telegram path</h3>
          <ol className="flex flex-col gap-2.5 text-sm leading-relaxed text-muted-foreground">
            {guide.map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted font-heading text-xs font-bold text-foreground">
                  {i + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <Faq />

      <footer className="mt-auto flex flex-col items-center gap-2 border-t pt-5 text-center text-xs leading-relaxed text-muted-foreground">
        <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-2">
          Source code on GitHub
        </a>
        <p className="flex items-start justify-center gap-1.5">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>Test version on Solana devnet. Test tokens have no cash value.</span>
        </p>
        <p>
          ₦ values:{" "}
          <a href={COINGECKO_ATTRIBUTION.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            {COINGECKO_ATTRIBUTION.text}
          </a>
        </p>
      </footer>
    </main>
  );
}
