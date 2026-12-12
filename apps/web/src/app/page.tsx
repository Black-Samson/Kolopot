import Link from "next/link";
import { Activity, Globe, HandCoins, Send, Users, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Faq } from "@/components/kolopot/faq";
import { RotationArt } from "@/components/kolopot/rotation-art";
import { SiteFooter, SiteHeader } from "@/components/kolopot/site-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DEMO_CIRCLE, DEMO_GROUP_URL } from "@/lib/demo";
import { botUsername } from "@/lib/server/web-url";

const STEPS: { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: Users, title: "Start a circle", text: "On the web, or with /newcircle in your Telegram group. Pick the amount in naira, how many people, weekly or monthly." },
  { Icon: Wallet, title: "Everyone pays their share", text: "From their own wallet. Everyone sees who has paid and who it's waiting on." },
  { Icon: HandCoins, title: "The pot goes to this round's member", text: "In the order people joined. Then the next round starts." },
];

const Cmd = ({ children }: { children: ReactNode }) => (
  <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">{children}</code>
);

/** Landing page: hero → how it works → try it (guides in a side panel) → FAQ → footer. */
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
      Tap <b className="text-foreground">Start on the web</b>, connect Phantom and tap <b className="text-foreground">Get test money</b>.
    </>,
    <>Create a circle, then open the invite link in a second wallet (or a second phone) to fill the seats.</>,
    <>Pay from each wallet, then release the pot. Everything is checked on Solana.</>,
  ];

  return (
    <>
      <SiteHeader />
      <main className="flex w-full flex-1 flex-col">
        {/* Hero: the promise on the left, the rotation on the right (under it on phones). */}
        <section className="page-x mx-auto grid w-full max-w-6xl items-center gap-10 pt-10 pb-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16 lg:pt-20 lg:pb-24">
          <div className="flex flex-col gap-6">
            <h1 className="max-w-[13ch] text-[2.6rem] leading-[1.02] font-bold sm:text-6xl lg:text-7xl">
              Your Ajo, without the collector.
            </h1>
            <p className="max-w-[36rem] text-lg leading-relaxed text-muted-foreground lg:text-xl">
              In a normal Ajo one person holds everyone&apos;s money. With Kolopot the pot is locked in a program on
              Solana: no one can run off with it, and every payment can be checked.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/start" className={cn(buttonVariants({ size: "lg" }), "h-12 px-6 text-base")}>
                <Globe aria-hidden /> Start a circle on the web
              </Link>
              {bot ? (
                <a href={`https://t.me/${bot}`} className={cn(buttonVariants({ size: "lg", variant: "outline" }), "h-12 px-6 text-base")}>
                  <Send aria-hidden /> Open the bot
                </a>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">Free to try on Solana devnet, with test tokens. No Telegram needed.</p>
          </div>
          <RotationArt className="mx-auto w-full max-w-[19rem] sm:max-w-sm lg:max-w-none" />
        </section>

        <section id="how" aria-labelledby="how-title" className="border-y bg-card/60">
          <div className="page-x mx-auto flex w-full max-w-6xl flex-col gap-8 py-14 lg:py-20">
            <div className="flex max-w-2xl flex-col gap-2">
              <h2 id="how-title" className="text-2xl font-bold lg:text-3xl">
                How it works
              </h2>
              <p className="text-muted-foreground">The same Ajo your group already runs. Only the collector is replaced.</p>
            </div>
            <ol className="grid gap-4 md:grid-cols-3 md:gap-6">
              {STEPS.map(({ Icon, title, text }, i) => (
                <li key={title} className="flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-xs">
                  <span className="flex items-center gap-3">
                    <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="font-heading text-sm font-semibold text-muted-foreground">Step {i + 1}</span>
                  </span>
                  <span className="flex flex-col gap-1.5">
                    <span className="font-heading text-lg leading-snug font-semibold">{title}</span>
                    <span className="leading-relaxed text-muted-foreground">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="try" aria-labelledby="try-title" className="page-x mx-auto grid w-full max-w-6xl gap-8 py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12 lg:py-20">
          <div className="flex flex-col gap-5 lg:sticky lg:top-24 lg:self-start">
            <div className="flex flex-col gap-2">
              <h2 id="try-title" className="text-2xl font-bold lg:text-3xl">
                Try it
              </h2>
              <p className="text-muted-foreground">Free, on Solana devnet with test tokens. Start on the website or in Telegram.</p>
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
              {DEMO_GROUP_URL ? (
                <a href={DEMO_GROUP_URL} className={buttonVariants({ size: "lg", variant: "outline" })}>
                  <UsersRound aria-hidden /> Join the demo group
                </a>
              ) : null}
              <Link href={`/c/${DEMO_CIRCLE}`} className={buttonVariants({ size: "lg", variant: "outline" })}>
                <Activity aria-hidden /> See a live circle
              </Link>
              <Link href="/me" className={buttonVariants({ size: "lg", variant: "ghost" })}>
                <Wallet aria-hidden /> My circles
              </Link>
            </div>
          </div>

          <aside aria-label="Step-by-step guides" className="flex flex-col gap-6 rounded-2xl border bg-card p-6 shadow-xs lg:p-8">
            <Guide title="Judging? No Telegram needed" steps={webGuide} />
            <div className="border-t" />
            <Guide title="Or the Telegram path" steps={guide} />
          </aside>
        </section>

        <div className="page-x mx-auto w-full max-w-6xl pb-6 lg:pb-12">
          <Faq />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

function Guide({ title, steps }: { title: string; steps: ReactNode[] }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-heading text-lg font-semibold">{title}</h3>
      <ol className="flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground lg:text-base">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted font-heading text-xs font-bold text-foreground">
              {i + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
