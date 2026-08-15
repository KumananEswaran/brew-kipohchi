# Image folders

Drop real photos in here — the landing page will pick them up once you wire
the paths into the JSON data files (see `src/data/`). Nothing is hardcoded
to a filename, so folder contents can change freely.

- `hero/` — wide shot for the top banner (recommend ≥1920×1080, landscape)
- `packages/kopi-o/`, `packages/kopi-c/`, `packages/kopi-tarik/` — one hero
  image per tier. Add the filename to that package's `"image"` field in
  `src/data/packages.json`, e.g. `"image": "/images/packages/kopi-c/cafe.jpg"`
- `gallery/` — general Ipoh shots (old town, caves, food, hot springs) for
  any gallery/strip section added later

Keep filenames lowercase, hyphenated, and web-sized (compress before adding —
large source photos slow the site down).
