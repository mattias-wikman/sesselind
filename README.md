# Sesse Lind

The sesselind.com portfolio as a self-contained static site, rebuilt from the original
Squarespace site. It has no dependency on Squarespace: every page, image and video is served
from this project.

Stack: Next.js 16 (App Router, static export), React 19, TypeScript 7, Tailwind CSS 4,
Motion 15, pnpm.

## Run it

```bash
pnpm install
pnpm dev      # http://localhost:4310
pnpm build    # static site in ./out, ready for any static host
```

## How it is put together

| Path | What it holds |
|---|---|
| `content/pages.json` | Every page: its sections, grid positions, gallery images and videos. The site renders from this file. |
| `content/site.json` | Site title, navigation and the Instagram link. |
| `app/globals.css` | Tailwind setup: design tokens, base type, and the rules for markup the site does not write itself (rich text, the video seek bar). Everything else is Tailwind classes on the components. |
| `components/GridSection.tsx` | Sections laid out on the 24-column (8 on phones) grid: Beauty, the motion pages, Info. Block positions come from `content/pages.json` as generated CSS. |
| `components/StripsGallery.tsx` | The justified-row galleries and their lightbox. Rows are packed like the original and then fill the exact width. |
| `components/VideoBlock.tsx` | The video player that replaces the hosted one. |
| `components/FilmOverlay.tsx` | Film tiles on Beauty Motion and the overlay they open in. |
| `components/Header.tsx` | Fixed header, navigation and the full-screen menu. |
| `components/motion.ts` | Easing curves shared by the animated components. |
| `public/media` | Served media: responsive image renditions, videos and posters. |
| `originals/images` | Full-size source images, one folder per page, named by gallery position and original filename. Never served; renditions are built from them. `content/originals.json` maps each image id to its file. |
| `source/html` | Snapshot of the original pages, kept as the reference the content was extracted from. |

There are 55 pages: Overview, Beauty, Beauty Motion, How To Motion, Info and 50 project
galleries linked from the Beauty tiles. URLs are the same as on the original site.

## Styling and motion

- Styling is Tailwind classes on the components. Sizes that scale with the viewport are written
  as arbitrary values (`px-(--page-padding)`, `text-[8.5vmin]`); the shared ones are CSS
  variables at the top of `app/globals.css`.
- Three custom breakpoints: `max-md:` is phones (below 768px), `max-sm:` the narrow lightbox
  (below 576px), and `compact:` the burger-menu header (phones and touch tablets).
- Motion (`motion/react`) runs the full-screen menu, the gallery reveal, the lightbox and the
  film overlay. Hover and scroll states (header hide and shrink, burger icon, video controls)
  are Tailwind transitions.

## Deliberate differences from the original

The first build matched the original's element positions on every page (`source/parity-baseline.json`
holds those measurements). These were then changed on purpose, so that baseline no longer
matches for widths and top positions:

- Header, grid sections and every gallery share one width, capped at 1800px, on all pages.
- Gallery rows end exactly on the right edge instead of within a few pixels of it.
- Every page that opens with images or video starts directly under the header. Info, which
  opens with text, keeps its spacing.
- On phones, galleries and the Beauty tiles use the same side margin as the header, and the
  videos on Beauty Motion and How To Motion no longer run off the right edge.
- The scrollbar's space is always reserved, so pages do not shift sideways between each other.

## Media

Media is about 3 GB and is kept out of git (see `.gitignore`).

```bash
pnpm media:download   # fetch originals and videos (needs ffmpeg; only works while the old site is still online)
pnpm media:images     # build WebP renditions into public/media/images
pnpm content          # regenerate content/pages.json from source/html
```

### Images that are too small

`pnpm media:audit` compares every image's pixel size with the largest size it is shown at and
writes `reports/image-audit.csv`. Copies of the images that fall short are in
`originals/scale-up-first` (soft even as thumbnails) and `originals/scale-up` (soft in the
lightbox on a laptop); each folder has a `targets.csv` with the width to reach. Save the
upscaled files over those copies, then run `pnpm media:upscaled`: it replaces the originals,
keeps the old ones in `originals/before-upscale`, and rebuilds the site's image sizes.

Squarespace serves images at 2500px at most, so 401 images that were uploaded larger were
downloaded at 2500px. The photographer's own files would be better sources for those.

On a fresh clone there is no media. Either copy `public/media` and `originals` from an existing
copy of the project (this also brings any upscaled images), or run `pnpm media:download` and
then `pnpm media:images` to rebuild them from the old site.

Keep a backup of `originals/` and `public/media/` before the Squarespace site is closed.
After that they cannot be downloaded again.

## Before going live

- **Typeface.** The site is set in Aktiv Grotesk, licensed through Adobe Fonts. Create an Adobe
  Fonts web project with Aktiv Grotesk Regular and Bold on the owner's account and set
  `NEXT_PUBLIC_ADOBE_FONTS_KIT=<project id>` in `.env.local` (and at the host). Without it the
  site falls back to Helvetica or Arial.
- **Media hosting.** The largest video is 117 MB and 20 videos are over 30 MB. Check the chosen host's file and deployment
  size limits, or serve `public/media` from object storage or a CDN.
- **Domain.** Point sesselind.com at the new host last, once the above is in place.
