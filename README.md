# philnickel

**SMM · Philippine Nickel Ore Trade Intelligence**  
菲律宾镍矿出口贸易情报平台

Live: https://nzobr.github.io/philnickel

Shipment-level Philippine customs detail, HS 2604 (nickel ores and concentrates),
EXPORT flow, 2020-01 to 2026-11. Internal SMM analytical tool.

## Access

Password-gated. The data is **not** stored in readable form in this repository:
`data/payload.enc` is an AES-256-GCM ciphertext whose key is derived from the password with
PBKDF2-SHA256 (200,000 iterations). Without the password the repository contains no readable
shipment data, company names or counterparties.

Decryption uses the Web Crypto API, which needs a secure context - the page works over
`https://` (GitHub Pages) or `http://localhost`, but not from a `file://` double-click.

## Layout

    index.html            page shell and markup
    assets/style.css      SMM design system (light + dark)
    assets/charts.js      SVG chart primitives, Robinson world projection
    assets/app.js         slicing, renderers, controls
    assets/gate.js        password gate + AES-GCM decryption
    data/payload.enc      encrypted payload: shipments + world geometry, gzipped
    refresh.py            rebuilds data/payload.enc from tendata.db

The world map geometry travels inside the payload rather than as its own file, and the
payload is gzipped before encryption: 432 KB of JSON ships as 119 KB.

## Refreshing the data

    python3 refresh.py
    git add -A && git commit -m "data refresh" && git push

Only `data/payload.enc` changes. GitHub Pages redeploys about a minute after the push.
`refresh.py --dry-run` reports the numbers without writing anything.

## Reading the numbers

Declared tonnage in this feed runs well above Philippine physical production
(MGB/DENR, roughly 33-35 Mwmt/yr). Shares, rankings, concentration and price direction are
reliable; **absolute tonnage is an index, not a physical volume.** See the Methodology tab.

Processing applied to the source feed, re-applied on every refresh:

- 168 exact duplicate records removed (9.0 Mt), consistently across 2020-2026
- 201 value-only rows (no tonnage) dropped
- 42 rows with unit-error values excluded from price only, tonnage retained
  (raw average $35.75/t vs corrected $27.79/t)
- Company names consolidated: buyers 292 to 155, miners 69 to 57
- Loading ports deliberately omitted: the field is empty for 2021-2024

Not for external distribution without review.
