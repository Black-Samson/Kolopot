"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { CurrencyPicker } from "./currency-picker";
import { ThemeToggle } from "./theme-toggle";

const LINKS = [
  { href: "/#how", label: "How it works" },
  { href: "/#try", label: "Try it" },
  { href: "/#faq", label: "FAQ" },
  { href: "/me", label: "My circles" },
  { href: "/start", label: "Start a circle" },
];

/** Phones and tablets: the nav links, currency and theme in a sheet. */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label="Menu"
        className="flex size-10 items-center justify-center rounded-lg border bg-card text-foreground focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </SheetTrigger>
      <SheetContent side="right" className="w-[min(20rem,85vw)] gap-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <SheetHeader>
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>
        <nav aria-label="Main" className="flex flex-col px-2">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="flex min-h-12 items-center rounded-lg px-3 text-base font-semibold hover:bg-muted"
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="mt-4 flex flex-col gap-4 border-t px-5 pt-5">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">Show amounts in</span>
            <CurrencyPicker />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">Theme</span>
            <ThemeToggle labels className="w-full" />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
