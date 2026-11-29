# Bantai project poster and banner

Editable source and deterministic exports for the Bantai hackathon pitch.

## Files

- `poster.html` — single editable HTML/CSS source for both layouts
- `render.cjs` — generates QR SVGs, the print PDF, and both PNG exports
- `assets/` — local fonts, Bantai vector icon, authentic app screenshots, and generated QR SVGs
- `exports/bantai-a1-landscape.pdf` — one-page A1 landscape PDF at 841 × 594 mm; text and layout shapes remain vector
- `exports/bantai-a1-landscape.png` — 6360 × 4492 px preview, approximately 192 DPI at A1 size
- `exports/bantai-web-1920x1080.png` — 1920 × 1080 px web/presentation banner

## Regenerate

The renderer needs Node.js, Chromium, `playwright-core`, and `qrcode`. The repository's frontend installation already supplies `qrcode`; point `NODE_PATH` at any local Playwright installation if one is not otherwise resolvable.

```sh
# From the repository root, using dependencies installed outside the repository:
TMP_RENDER_DEPS="$(mktemp -d)"
npm install --prefix "$TMP_RENDER_DEPS" playwright qrcode
"$TMP_RENDER_DEPS/node_modules/.bin/playwright" install chromium
NODE_PATH="$TMP_RENDER_DEPS/node_modules" node design/banner/render.cjs
```

`render.cjs` also recognizes the existing frontend `node_modules` and the local ignored UI-review Playwright installation when present. It never fetches assets during rendering. Do not commit the temporary dependency directory.

## Sources and attribution

- Project facts, exact addresses, limitations, and live links: repository `README.md` and `deployments/devnet.json`.
- Color, typography, shape, and elevation direction: `frontend/design/stitch/DESIGN.md`.
- Bantai icon: `design/logo/bantai-icon.svg`, copied locally to `assets/bantai-icon.svg`.
- Authentic UI captures, copied without UI alteration from the ignored review workspace:
  - `.agents/tasks/bantai-ui-stitch/screenshots/13-overview-active-pos.png`
  - `.agents/tasks/bantai-ui-stitch/screenshots/08-checkout-waiting-for-payment.png`
  - `.agents/tasks/bantai-ui-stitch/screenshots/11-payment-success.png`
- DM Serif Display and Inter font files: [Google Fonts](https://fonts.google.com/), distributed under the SIL Open Font License. Files are stored locally so the source and exports do not hotlink.
- QR codes: generated locally from the exact live-demo and GitHub URLs with `qrcode`, error-correction level H and a four-module quiet zone.
- Technology badges use simple monochrome letter tokens and product names, not fabricated official logos. Product names belong to their respective owners. This avoids uncertain third-party logo licensing while retaining clear visual identification for Solana, Rust, Anchor, Next.js, TypeScript, Node.js, Express, Tailwind CSS, Vercel, Render, CoinGecko, and the supporting stack.

## Validation record

The distance-readability finding-fix exports were reviewed at full output size and at 1200 px zoomed-out poster/projector views. The A1 PNG is 6360 × 4492 px (approximately 192 DPI at A1), the banner is 1920 × 1080 px, and the PDF is one 841 × 594 mm page. Supporting A1 copy is now generally 4.1–4.7 mm (about 11.6–13.3 pt), and detailed banner copy is 14–17 px with 112 px CTA codes. The review checked hierarchy, clipping, overlap, contrast, screenshot authenticity, spelling, the Solana Pay distinction, honest limitations, exact links, and the payment-program address. Browser geometry checks found no hidden panel content beyond a one-pixel rounding difference, and visual review found no clipping or malformed layout.

The final PDF uses opaque print cards and omits CSS shadows. macOS Quick Look independently rasterized the PDF at 3000 × 2119 px without transparency artifacts.

A local `jsQR` check decoded both expected CTA URLs directly from each final PNG export:

- `https://bantai-dev3pack-hackathon.vercel.app`
- `https://github.com/rogerpurnomo/Bantai_Dev3packHackathon`

The A1 PNG also contains the authentic QR visible inside the checkout screenshot; that embedded app QR is evidence from the captured dev environment and is not one of the poster CTA codes.
