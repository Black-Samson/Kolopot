import type { ReactNode } from "react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

/**
 * Landing-page FAQ. Every answer was checked against the program and the code (5 Dec 2026):
 * keep it that way. If a rule changes (penalties, fees, mainnet, program upgrades), change this.
 */
const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: "What is Kolopot?",
    a: "Kolopot runs an Ajo/Esusu savings circle from your Telegram group or from this website. Everyone puts in the same amount each round, and the whole pot goes to one member in turn, until everyone has received it once.",
  },
  {
    q: "Who holds the money?",
    a: (
      <>
        Nobody. Contributions go into a vault controlled by the Kolopot program on Solana, not by the group admin or a
        collector. The pot can only be paid to the member whose turn it is, and only after everyone has paid. One honest
        note: while Kolopot is a test version, its developer can still update the program.
      </>
    ),
  },
  {
    q: "What happens if someone doesn't pay?",
    a: "The round waits. The pot isn't released until every member has paid. The bot shows who it's waiting on, and once a round has been open for more than half its time, it posts a reminder in the group (at most once a day). There are no penalties yet. That's on our roadmap.",
  },
  {
    q: "Can the admin cancel the circle or take the money?",
    a: "The admin can't take the money. They can only close a circle before it starts (while seats are still open, so nobody has paid in yet) or after every member has received the pot.",
  },
  {
    q: "Is this real money?",
    a: "Not yet. Kolopot currently runs on Solana devnet with test USDC that has no cash value, so anyone can try it for free. Moving to real money needs a security audit and legal review first.",
  },
  {
    q: "Why USDC? And why show naira?",
    a: "USDC is a digital dollar, so the amount each member pays stays the same in USDC. Because people think in naira, amounts are also shown in ₦ using the latest CoinGecko rate, with the time of that rate. It's the official exchange rate, not the street (P2P) rate. Naira values change as the exchange rate moves. Tap any converted amount to see the exact rate and where it came from.",
  },
  {
    q: "What do I need to use it?",
    a: (
      <>
        A Solana wallet such as Phantom or Solflare (set to Devnet for now). Telegram is optional: on the website, tap{" "}
        <strong>Start on the web</strong>, connect your wallet and tap <strong>Get test money</strong> (once a day). In
        Telegram, link your wallet with <code className="font-mono">/start</code> in a private chat with the bot, then send{" "}
        <code className="font-mono">/faucet</code>. If your wallet has almost no SOL, you also get a little test SOL for fees.
      </>
    ),
  },
  {
    q: "Can I start on the website and use Telegram later?",
    a: (
      <>
        Yes. Create the circle on the website, then add the bot to your group and send{" "}
        <code className="font-mono">/attach</code> with the circle&apos;s link. The bot checks on Solana that your linked
        wallet created the circle before it attaches it.
      </>
    ),
  },
  {
    q: "What is a private circle?",
    a: "On this website, a private circle hides members' names and wallets from anyone who isn't in it; members see them after signing in with their wallet. Payments themselves are still public on Solana, because every Solana transaction is. Private payments on-chain are on our roadmap.",
  },
  {
    q: "What does saving in naira (cNGN) mean?",
    a: "cNGN is a naira stablecoin: 1 cNGN is designed to be worth ₦1. Circles that save in naira use a free test version on devnet. The value page shows how the real cNGN is trading on Solana right now, from CoinGecko, including when it is off its ₦1 peg.",
  },
  {
    q: "Does it cost anything?",
    a: "Kolopot takes no fee: the whole pot goes to the member. Each action needs a tiny Solana network fee, and new accounts need a small storage deposit (rent), mostly paid by the admin when creating the circle. On devnet all of this is paid in test SOL, so trying Kolopot costs nothing.",
  },
];

export function Faq() {
  return (
    <section aria-labelledby="faq" className="grid gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-12">
      <div className="flex flex-col gap-2">
        <h2 id="faq" className="text-2xl font-bold lg:text-3xl">
          Frequently asked questions
        </h2>
        <p className="max-w-sm text-muted-foreground">
          The short answers. Everything here is checked against how Kolopot actually works today.
        </p>
      </div>
      {/* No defaultValue: every question starts closed. */}
      <Accordion type="single" collapsible className="border-t">
        {FAQ.map(({ q, a }, i) => (
          <AccordionItem key={q} value={`q${i}`}>
            <AccordionTrigger className="min-h-11 items-center text-base font-semibold hover:no-underline">{q}</AccordionTrigger>
            <AccordionContent className="leading-relaxed text-muted-foreground">{a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
