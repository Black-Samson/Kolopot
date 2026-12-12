import Link from "next/link";
import { Plus } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CurrencyPicker } from "./currency-picker";
import { MobileMenu } from "./mobile-menu";
import { Brand } from "./brand";
import { ThemeToggle } from "./theme-toggle";

export const NAV_LINKS = [
  { href: "/#how", label: "How it works" },
  { href: "/#try", label: "Try it" },
  { href: "/#faq", label: "FAQ" },
  { href: "/me", label: "My circles" },
] as const;

/**
 * Full-width top bar. Desktop: brand, links, currency, theme, "Start a circle". Phones and
 * tablets: brand, "Start", and a menu with the rest. Clears the iPhone notch.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/75">
      <div className="page-x mx-auto flex h-16 w-full max-w-6xl items-center gap-4">
        <Link href="/" aria-label="Kolopot home" className="rounded-lg focus-visible:outline-2 focus-visible:outline-ring">
          <Brand />
        </Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="flex h-10 items-center rounded-lg px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden items-center gap-2 lg:flex">
            <CurrencyPicker />
            <ThemeToggle />
          </div>
          <Link href="/start" className={cn(buttonVariants({ size: "sm" }), "h-10 px-3 lg:px-4")}>
            <Plus aria-hidden /> <span className="hidden sm:inline">Start a circle</span>
            <span className="sm:hidden">Start</span>
          </Link>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}

const GITHUB_URL = "https://github.com/Black-Samson/Kolopot";

/** Slim footer: source, devnet note, CoinGecko attribution. */
export function SiteFooter() {
  return (
    <footer className="mt-12 border-t">
      <div className="page-x mx-auto flex w-full max-w-6xl flex-col gap-3 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-xs leading-relaxed text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>Test version on Solana devnet. Test tokens have no cash value.</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1">
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-2">
            Source code on GitHub
          </a>
          <span>
            Exchange rates:{" "}
            <a href="https://www.coingecko.com" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              Data provided by CoinGecko
            </a>
          </span>
        </p>
      </div>
    </footer>
  );
}
