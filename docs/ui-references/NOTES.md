# UI reference notes (for the Prompt 10 design pass)

The screenshots in this folder are kept **local only** (git-ignored, they contain personal info).

| Ref | Local file | Mode |
|---|---|---|
| ref-1 | `photo_2026-12-03_08-07-38.jpg` | light |
| ref-2 | `photo_2026-12-03_08-08-16.jpg` | dark |

Both are the home screen of a Nigerian fintech app.

## Rule: layout only

Take the **layout patterns only**: not its colours, icons, illustrations or branding.
Kolopot must look like its own product. Colours come from the tokens in
`apps/web/src/app/globals.css`, icons from Lucide.

## Home screen patterns to adopt

1. **Greeting header.** "Hi, <name>" with an avatar; the circle name underneath.
2. **Pot card at the top.**
   - Big, bold pot amount in ₦, with the USDC amount below it (plus "rate as of <time>" and CoinGecko attribution, per CLAUDE.md).
   - "Round X of N".
   - Progress of who has paid this round.
   - Primary **"Pay my share"** button inside the card (in the place of the reference's "Add Money" button).
3. **Quick actions.** A row of 4 rounded tiles, icon + label: **Pay**, **Members**, **History**, **Share status**.
4. **Latest activity row.** E.g. "Ada paid ₦13,571 · 2 min ago" with a green success state.
   (Example copy only. Real rows come from on-chain `Contributed` events and the live rate, never placeholder data.)
5. **Value card.** The ₦ vs USDC chart sits where the reference has its promo cards (below the activity row).

## Visual style

- Rounded white cards on a soft grey background (dark mode: raised dark cards on a near-black background).
- Generous spacing.
- Big bold amounts, small grey labels.
- Must support **light and dark mode**.
- Mobile-first: these screens are opened from Telegram on a phone.
