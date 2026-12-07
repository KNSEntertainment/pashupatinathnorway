---
description: UI layout, typography, and warm temple color system guidelines for Pashupatinath Norway Temple.
---

# UI Design & Layout Guidelines

Follow these visual and layout conventions when building or updating public-facing components in this repository (reference implementation: `components/DemoBookingSection.tsx` and `components/CancelBookingPanel.tsx`).

## Color Palette (Warm & Restrained)
- **Surfaces & Borders**: Use warm `stone` neutrals (`bg-stone-50/70`, `bg-stone-100/70`, `border-stone-200`, `text-stone-900`, `text-stone-600`) rather than cold `gray-*` or pastel gradients.
- **Primary Accent (`brand_secondary`, `#CC0000`)**: Reserve temple crimson for intentional focal points—active mode/step underlines, primary payment/submit buttons, selected prices/totals, and required-field asterisks.
- **Secondary Accent (Soft Amber / Gold)**: Use sparingly for subtle warmth—thin section dividers (`bg-amber-500/80`), faint selected-card washes (`bg-amber-50/35`), completed-step badges, or an occasional metadata tag (`bg-amber-50 border-amber-200/80 text-amber-900`).
- **Semantic Colors**: Keep `emerald` strictly for confirmed/savings states (e.g., member discount savings) and `red` for error or cancellation states.

## Avoid Generic "AI UI" Patterns
- Do **not** add `Sparkles` icons or bright gradient pill badges above section headings.
- Do **not** use full-bleed pastel section gradients, heavy colored drop-shadows (`shadow-lg shadow-red-900/15`), filled numbered accent circles next to every subheading, or multiple competing colored pills on a single card.
- Keep card metadata clean and inline (dot-separated `·` text) with flat `shadow-sm` architectural borders.

## Typography & Readability
- Use generous, accessible font sizes across interactive sections:
  - Section headings: `text-3xl sm:text-4xl font-bold tracking-tight`
  - Subheadings / step titles: `text-lg sm:text-xl font-semibold`
  - Card titles, prices, and form inputs/selects: `text-base` (`h-11` inputs/selects, `h-12` primary buttons)
  - Descriptions, labels, and metadata: `text-sm` (avoid `text-[11px]` or `text-xs` for primary content)
- Apply `tabular-nums` to prices, dates, durations, and time slots.

## Multi-Step Interactive Flows
- For multi-stage user flows (e.g., booking or registration), avoid dumping all options into one tall form.
- Prefer a **guided horizontal step flow** (e.g., `1. Service` → `2. Date & Time` → `3. Your Details`) with **Back** / **Continue** controls, clickable completed steps, and a **persistent summary sidebar** (`lg:col-span-5` on `stone-100/70`) showing live selections, quick **Change** links, and itemized totals.
