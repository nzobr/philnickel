# philnickel

**SMM · Philippine Nickel Ore Trade Intelligence**
菲律宾镍矿出口贸易情报平台

Live: https://nzobr.github.io/philnickel

Shipment-level Philippine customs detail, HS 2604 (nickel ores and concentrates),
EXPORT flow, 2020-01 to 2026-11. Internal SMM analytical tool.

## Access

The page is password-gated. The data is **not** stored in readable form in this repository:
`data/payload.enc` is an AES-256-GCM ciphertext whose key is derived from the password with
PBKDF2-SHA256 (200,000 iterations). Without the password the repository contains no readable
shipment data, company names or counterparties.

Decryption uses the Web Crypto API, which requires a secure context — the page works over
`https://` (GitHub Pages) or `http://localhost`, but not from a `file://` double-click.

## Layout

```
index.html            page shell and markup
assets/style.css      SMM design system (light + dark)
assets/world.js       country ISO map + world geometry
assets/charts.js      SVG chart primitives, Robinson projection
assets/app.js         slicing, renderers, controls
assets/gate.js        password gate + AES-GCM decryption
data/payload.enc      encrypted pre-aggregated shipment payload
```

## Reading the numbers

Declared tonnage in this feed runs well above Philippine physical production
(MGB/DENR, roughly 33-35 Mwmt/yr). Shares, rankings, concentration and price direction are
reliable; **absolute tonnage is an index, not a physical volume.** See the Methodology tab.

Processing applied to the source feed:

- 170 exact duplicate records removed (9.1 Mt), consistently across 2020-2026
- 201 value-only rows (no tonnage) dropped
- 42 rows with unit-error values excluded from price only — tonnage retained
  (raw average $35.75/t vs corrected $27.79/t)
- Company names consolidated: buyers 292 to 126, miners 69 to 56
  (includes 25 hand-checked typo/truncation variants, e.g. GUANDONG -> GUANGDONG CENTURY TSINGSHAN)
- Loading ports deliberately omitted: the field is empty for 2021-2024

Group view maps only confirmed parents (Nickel Asia, Global Ferronickel, Marcventures,
Benguet, Lygend) covering 39% of tonnage. CTP+Carrascal, Zambales and TVI/Agata were
checked and deliberately left ungrouped -- see `groups.py` for the reasoning.

Not for external distribution without review.
