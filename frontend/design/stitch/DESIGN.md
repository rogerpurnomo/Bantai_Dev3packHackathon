---
name: Bantai
colors:
  surface: '#fcf9f4'
  surface-dim: '#dcdad5'
  surface-bright: '#fcf9f4'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f6f3ee'
  surface-container: '#f0ede8'
  surface-container-high: '#ebe8e3'
  surface-container-highest: '#e5e2dd'
  on-surface: '#1c1c19'
  on-surface-variant: '#4d444a'
  inverse-surface: '#31302d'
  inverse-on-surface: '#f3f0eb'
  outline: '#7e747a'
  outline-variant: '#cfc3ca'
  surface-tint: '#71566c'
  primary: '#241022'
  on-primary: '#ffffff'
  primary-container: '#3a2437'
  on-primary-container: '#a88aa1'
  inverse-primary: '#debdd6'
  secondary: '#506600'
  on-secondary: '#ffffff'
  secondary-container: '#d0ef78'
  on-secondary-container: '#556d00'
  tertiary: '#1d1323'
  on-tertiary: '#ffffff'
  tertiary-container: '#322739'
  on-tertiary-container: '#9d8da3'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#fbd8f2'
  primary-fixed-dim: '#debdd6'
  on-primary-fixed: '#291427'
  on-primary-fixed-variant: '#573f53'
  secondary-fixed: '#d0ef78'
  secondary-fixed-dim: '#b4d25f'
  on-secondary-fixed: '#161f00'
  on-secondary-fixed-variant: '#3c4d00'
  tertiary-fixed: '#efdcf4'
  tertiary-fixed-dim: '#d2c1d8'
  on-tertiary-fixed: '#221828'
  on-tertiary-fixed-variant: '#4f4255'
  background: '#fcf9f4'
  on-background: '#1c1c19'
  surface-variant: '#e5e2dd'
typography:
  display-lg:
    fontFamily: DM Serif Display
    fontSize: 36px
    fontWeight: '400'
    lineHeight: 42px
    letterSpacing: -0.02em
  display-lg-mobile:
    fontFamily: DM Serif Display
    fontSize: 30px
    fontWeight: '400'
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: DM Serif Display
    fontSize: 28px
    fontWeight: '400'
    lineHeight: 34px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 26px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Inter
    fontSize: 17px
    fontWeight: '600'
    lineHeight: 22px
  numeral-lg:
    fontFamily: Inter
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 38px
    letterSpacing: -0.02em
  numeral-md:
    fontFamily: Inter
    fontSize: 22px
    fontWeight: '700'
    lineHeight: 28px
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
    letterSpacing: 0.02em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  margin: 1.25rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
---

## Brand & Style

Bantai is a calm, premium, and trustworthy fintech QR payment application designed for Malaysian shops and everyday merchants. The target audience spans urban retail owners, café operators, and everyday consumers who value speed, clarity, and financial confidence without visual clutter. The interface evokes a sense of quiet authority and effortless precision—replacing typical loud, transactional payment UIs with a refined, editorial-grade financial experience.

This design system blends **Minimalism** with **Corporate / Modern** sensibility: generous warm whitespace, deliberate typographic contrast, and tactile, softly rounded surfaces. High-contrast display serifs introduce editorial warmth and approachability, while disciplined geometric sans-serifs and tabular numerals ensure instant scannability at the point of sale.

## Colors

The palette is anchored in a warm, light-first foundation that reduces eye strain and feels welcoming in bright retail environments.

- **Primary (`#3A2437`):** Deep aubergine/plum used for primary pill buttons, active navigation states, dark accent panels (such as balance and QR summary cards), and primary text on light surfaces.
- **Secondary / Accent (`#D8F77F`):** Soft lime/chartreuse reserved for positive financial highlights, percentage growth indicators, and **Paid** transaction statuses. Always pair with deep plum (`#3A2437`) text for accessible contrast.
- **Tertiary & Secondary Neutrals (`#C9B8CF`, `#8E7290`):** Lavender-mauve and muted mauve used for secondary data visualization segments, subtle icon chip backgrounds, and supporting metadata.
- **Background & Surfaces (`#F6F3EE`, `#FFFFFF`):** A warm off-white canvas (`#F6F3EE`) paired with pure white (`#FFFFFF`) elevated cards to create gentle separation without harsh borders.
- **Semantic Status Colors:**
  - **Paid / Positive:** Soft lime (`#D8F77F`) background with deep plum (`#3A2437`) text.
  - **Pending:** Warm amber (`#F5A623` / soft amber tint `#FEF3C7` with dark amber text `#92400E`).
  - **Cancelled / Alert:** Warm rose (`#E0556B`) for error states, negative trends, and cancelled transactions.

## Typography

The typographic hierarchy pairs editorial elegance with financial precision:

- **Display & Page Titles (`DM Serif Display`):** Used for primary screen titles, onboarding statements, and hero headers. Use *italic* styling selectively on key words within a title (e.g., "Money, Made *Clear*") to create a signature editorial cadence.
- **UI & Body (`Inter`):** Used across all navigation, transaction lists, forms, and microcopy for crisp legibility at small sizes.
- **Financial Numerals (`Inter`):** Currency amounts use `tabular-nums` (`font-variant-numeric: tabular-nums`) so columns of figures align cleanly. Whole currency units are rendered in bold (`700`), while decimal cents (e.g., `.42`) step down to regular weight (`400`) and slightly muted opacity for effortless scanning.

## Layout & Spacing

The layout uses a **fluid grid** tailored primarily for mobile-first point-of-sale and on-the-go merchant workflows, scaling cleanly to tablet and desktop dashboards.

- **Mobile (< 640px):** 4-column fluid grid with `1rem` (`16px`) gutters and `1.25rem` (`20px`) outer screen margins. Cards stack vertically with `1rem` (`space-md`) gaps.
- **Tablet (640px – 1024px):** 8-column fluid grid with `1.25rem` (`20px`) gutters and `1.5rem` (`24px`) margins, allowing summary cards and recent transactions to sit side-by-side.
- **Desktop (> 1024px):** 12-column fluid grid capped at a comfortable reading width (`1200px` max-width) with `1.5rem` (`24px`) gutters.

Internal card padding consistently uses `1rem` (`space-md`) to `1.5rem` (`space-lg`) to preserve breathing room around financial data.

## Elevation & Depth

Visual hierarchy relies on **tonal layers** paired with **soft ambient shadows**:

- **Base Canvas:** Warm off-white (`#F6F3EE`) acts as the recessed ground plane.
- **Elevated Cards:** Pure white (`#FFFFFF`) surfaces sit above the canvas, reinforced by a subtle, diffused shadow (`0 4px 20px rgba(58, 36, 55, 0.05)`) tinted with deep plum rather than pure black.
- **Dark Accent Panels:** Deep aubergine (`#3A2437`) balance and QR cards use tonal contrast rather than heavy shadows to command immediate focus.
- **Interactive Overlays:** Modals, bottom sheets, and QR scanner overlays use a slightly deeper ambient shadow (`0 12px 32px rgba(58, 36, 55, 0.12)`) to clearly separate from underlying content.

## Shapes

The shape language is **Rounded** (`0.5rem` base, `1rem`–`1.5rem` for cards), conveying warmth, approachability, and modern polish:

- **Cards & Panels:** Generous `16px` (`1rem`) to `24px` (`1.5rem`) corner radii soften the density of financial data.
- **Buttons & Status Badges:** Full pill shapes (`9999px` / `rounded-full`) for primary actions, quick-action buttons, and status chips.
- **Icon Containers:** Softly rounded square chips (`12px` / `0.75rem` radius) housing thin, rounded line icons.

## Components

- **Buttons:**
  - *Primary:* Deep plum (`#3A2437`) pill button with pure white (`#FFFFFF`) `label-lg` text. Height `48px`–`52px` for comfortable thumb reach.
  - *Secondary:* Warm off-white (`#F6F3EE`) or soft lavender-tinted (`#C9B8CF` at 20% opacity) pill button with deep plum text.
  - *Icon Quick Actions:* Square-rounded (`16px` radius) or pill containers with a centered thin rounded line icon and `label-md` caption below.
- **Chips & Status Badges:**
  - *Paid / Positive:* Soft lime (`#D8F77F`) fill with deep plum (`#3A2437`) text and optional upward-right arrow icon.
  - *Pending:* Soft amber tint with dark amber text.
  - *Cancelled / Alert:* Soft rose tint with warm rose (`#E0556B`) text.
- **Iconography:** Thin, rounded-stroke line icons (`1.5px` stroke) placed inside `40px × 40px` soft-tinted square chips (`12px` radius) using muted mauve or neutral off-white backgrounds.
- **Cards:** Pure white (`#FFFFFF`) background, `20px` (`1.25rem`) corner radius, `1.25rem` internal padding, and soft plum-tinted ambient shadow.
- **Transaction Lists:** Clean vertical rows with a `40px` rounded-square icon chip on the left, merchant/shop name (`headline-sm`) and timestamp (`label-md` in `#8E7290`) in the center, and right-aligned tabular currency (`numeral-md` or `body-lg` bold) with lighter decimal cents.
- **Input Fields:** `48px` height, `12px` corner radius, `#FFFFFF` background with a subtle `1px` `#C9B8CF` border that transitions to `#3A2437` on focus.
- **Checkboxes & Radio Buttons:** `20px` controls with `6px` radius (checkbox) or full circle (radio), using `#3A2437` fill and white checkmark when selected.
- **QR Payment Sheet:** A dedicated dark plum (`#3A2437`) or pure white elevated modal featuring a centered DuitNow/Bantai QR code frame, merchant name in `DM Serif Display`, and a one-tap pill button to share or save the receipt.
