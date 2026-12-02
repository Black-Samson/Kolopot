# Kolopot UI guide: what each tool does and how to use it

Everything below is already installed in `apps/web`. To see it all working together:

```bash
cd ~/code/kolopot
pnpm install
pnpm dev            # then open http://localhost:3000/ui-kit
```

The `/ui-kit` page is a practice page with **demo data only**: no wallet, no chain, no real rates. Click **Pay my share**, then **Release the pot**, and watch each tool do its job. The code is in `apps/web/src/app/ui-kit/ui-kit-demo.tsx` and has comments throughout, so read it next to this guide.

---

## The mental model (read this first)

There are three layers:

| Layer | Tool | What it decides |
|---|---|---|
| **Look** | Tailwind CSS + the design tokens in `globals.css` | Colours, spacing, corners, fonts |
| **Building blocks** | shadcn/ui (built on Radix) | Buttons, cards, badges, avatars, progress bars |
| **Details** | Lucide, Sonner, Motion, Recharts | Icons, notifications, animation, charts |

**The key idea:** shadcn components are **files in your repo** (`apps/web/src/components/ui/`), not a locked library. You (or Claude Code) can open `button.tsx` and change it. You also never hard-code colours. You use names like `bg-primary`, and the actual colour lives in **one place**: the `:root` block in `apps/web/src/app/globals.css`. Change `--primary` there and every green button in the app changes.

---

## 1. Tailwind CSS: styling with class names

You style elements by stacking small class names instead of writing CSS files.

```tsx
<div className="flex items-center gap-3 rounded-xl border bg-card p-5 shadow-sm">
```
Reads as: flexbox, vertically centred, 12px gaps, rounded corners, a border, card background, 20px padding, small shadow.

Classes you'll see a lot:
- Layout: `flex`, `grid`, `gap-3`, `items-center`, `justify-between`, `w-full`, `max-w-md`, `mx-auto`
- Spacing: `p-5` (padding), `px-4` (left and right), `mt-2` (top margin), `space-y-2` (gaps between children)
- Text: `text-sm`, `text-4xl`, `font-bold`, `text-muted-foreground`
- Colours (from our tokens): `bg-primary`, `text-primary`, `bg-muted`, `text-success`, `bg-accent`
- Mobile first: classes apply to phones by default. Prefix a class with `md:` to apply it only on bigger screens.

**Our tokens** (`globals.css`): `primary` = trust green (main actions), `accent` = warm gold ("your turn" / "Next"), `success` = paid, `warning` = waiting, `muted` = quiet backgrounds and secondary text.

## 2. shadcn/ui + Radix: ready-made building blocks

Already added: `Button`, `Card`, `Badge`, `Avatar`, `Progress`, `Toaster` (Sonner).

```tsx
import { Button } from "@/components/ui/button";

<Button>Pay my share</Button>                  // default = green
<Button variant="accent">Release the pot</Button>
<Button variant="outline" size="lg">Reset</Button>
<Button asChild><Link href="/c/abc">Open</Link></Button>  // button style on a link
```

- **Variants** (`variant=`, `size=`) are defined at the top of each component file using `cva`. Add your own there. For example, `size="lg"` is a 48px-tall button, a comfortable thumb target on a phone.
- **Radix** handles the parts that are hard to get right (keyboard, screen readers, focus) for things like Avatar and Progress, and for Dialog/Sheet later. You never style Radix directly; shadcn wraps it.

**Adding more components** (on your computer, this works normally):
```bash
cd apps/web
pnpm dlx shadcn@latest add dialog sheet skeleton separator input
```
Likely next: `sheet` (a bottom drawer for wallet choice on mobile), `skeleton` (loading placeholders), `dialog` (confirm before paying), `input`, `separator`.

> Note: the cloud workspace where this repo was first set up couldn't reach the shadcn website, so the first six components were written by hand in the same style. `components.json` is configured, so the CLI will work on your machine from now on.

## 3. Lucide: icons

```tsx
import { Wallet, CircleCheck, Hourglass, PiggyBank } from "lucide-react";

<CircleCheck className="size-5 text-success" />
```
Find icons at **lucide.dev/icons**. Search a word, then copy the name. Size them with `size-4` / `size-5`, and colour them with `text-...`. Inside a `Button` they size themselves automatically.

Kolopot's icon vocabulary (keep it consistent): `CircleCheck` = paid · `Hourglass` = waiting · `Sparkles` = next / your turn · `PiggyBank` = pot / payout · `Wallet` = pay / connect · `Users` = the circle · `ExternalLink` = view on Explorer · `ShieldCheck` = trust.

## 4. Sonner: toast notifications

`<Toaster />` is already placed once in `app/layout.tsx`. Call `toast` from any client component:

```tsx
import { toast } from "sonner";

toast.success("Paid ✓");
toast.error("Payment failed — nothing was taken from your wallet");

// The one you'll use most: one toast that follows a transaction from start to end
toast.promise(sendTransaction(), {
  loading: "Sending your 10 USDC…",
  success: "Confirmed on Solana ✓",
  error: "Payment failed — nothing was taken from your wallet",
});
```
**Rule for Kolopot:** every transaction gets a `toast.promise`. Users (and judges) should never wonder "did it work?"

## 5. Motion: animation (use sparingly)

```tsx
import { motion, AnimatePresence } from "motion/react";

<motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
  Appears by fading and sliding up
</motion.div>
```
- `initial` = where it starts, `animate` = where it ends, `exit` = how it leaves.
- Wrap things that appear and disappear in `<AnimatePresence>` so the exit animation can play.
- `transition={{ type: "spring", stiffness: 400, damping: 18 }}` gives the bouncy "pop" feel. Higher stiffness is snappier; lower damping is bouncier.

**Only two moments in Kolopot get animation:** the paid tick popping in, and the payout celebration. More than that starts to feel like a casino, which is the opposite of trust.

## 6. Recharts: charts

```tsx
<ResponsiveContainer width="100%" height="100%">
  <LineChart data={points}>
    <XAxis dataKey="date" />
    <YAxis />
    <Tooltip />
    <Line dataKey="ngnPerUsdc" stroke="var(--chart-1)" dot={false} />
  </LineChart>
</ResponsiveContainer>
```
- `data` is an array of objects, and `dataKey` says which field to plot.
- Always put it inside a parent with a fixed height (`h-56`), or it renders at 0px.
- It only runs in client components (`"use client"` at the top).
- For Kolopot, the data will come from CoinGecko's ₦/USDC history (Prompt 11), always with "Data provided by CoinGecko" and the time.

---

## 7. UI UX Pro Max: a design advisor skill for Claude Code

This isn't a library in the app. It's a **skill** that gives Claude Code a database of styles, colour palettes, font pairings and UX rules, so it makes better design choices. It needs Python 3 (already in WSL).

Install it on your machine (inside WSL), using either option:
```bash
# Option A: Claude Code plugin
claude plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill
claude plugin install ui-ux-pro-max@ui-ux-pro-max-skill

# Option B: skills CLI
npx skills add https://github.com/nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max
```
Source: github.com/nextlevelbuilder/ui-ux-pro-max-skill. Restart Claude Code after installing.

**How to use it:** run it once **before Prompt 10**, to decide the design system. Don't run it on every task.
```
/ui-ux-pro-max Recommend a design system for Kolopot: a mobile-first fintech web app for Ajo savings circles used by market traders in Lagos, opened from Telegram on Android phones. Feel: warm, trustworthy, calm — not a crypto dashboard. Stack: Next.js + Tailwind v4 + shadcn/ui. Give me: colour palette (as OKLCH values for our globals.css tokens: primary, accent, success, warning, muted, background), font pairing, radius, spacing, and 5 UX rules for payment screens. Don't edit any files yet.
```
Then review what it suggests. If you like it, tell Claude Code: *"Apply that palette to the tokens in apps/web/src/app/globals.css only."*

---

## Talking to Claude Code about UI: prompts that work

- Say **which component and file**: "In `apps/web/src/app/c/[circle]/pay/page.tsx`, make the amount bigger…"
- Name **the tool**: "Use a shadcn `Sheet` for the wallet picker", "Use `toast.promise` for the transaction".
- Say **what not to touch**: "Don't change any logic or data fetching, only styling."
- Give **references**: "Match the card style in `docs/ui-references/ref-2.png`."
- Ask it to **check on a phone width**: "Make sure it works at 360px wide."

## Rules (also in CLAUDE.md)
1. Only these UI libraries. Ask before adding any other.
2. Colours only through tokens. No hex codes in components.
3. Every transaction uses `toast.promise`.
4. Motion only for the paid tick and the payout celebration.
5. CoinGecko attribution is visible wherever its data appears.
6. Remove or unlink `/ui-kit` before submission.
