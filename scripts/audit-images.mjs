// Image resolution audit: compares each original's pixel size with the largest size it is
// shown at, as a gallery thumbnail and in the lightbox, at 2x (Retina) density.
// Writes reports/image-audit.csv and prints a summary.   node scripts/audit-images.mjs
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8'));
const pagesFile = read('content/pages.json');
const pages = pagesFile.pages ?? pagesFile;
// Pixel sizes come from content/images.json, which is rebuilt from the files in originals/images.
const actual = Object.fromEntries(Object.values(read('content/images.json')).map((image) => [image.id, image]));

const DENSITY = 2;
// An image within 5% of the size it needs counts as sharp; the difference is not visible.
const TOLERANCE = 0.95;
const MAX = 1800;
const VIEWPORTS = [
  { name: 'phone', w: 390, h: 844 },
  { name: 'laptop', w: 1440, h: 900 },
  { name: 'desktop', w: 1920, h: 1080 },
  { name: 'large', w: 2560, h: 1440 },
];

// Same row packing as components/StripsGallery.tsx.
function thumbWidths(ratios, width, gutter, target) {
  const limit = width + gutter + 0.25 * target;
  const rows = [{ items: [], rowWidth: 0 }];
  ratios.forEach((ratio, index) => {
    let row = rows[rows.length - 1];
    const w = Math.round(ratio * target);
    if (row.rowWidth + w > limit) rows.push((row = { items: [], rowWidth: 0 }));
    row.items.push(index);
    row.rowWidth += w;
  });
  if (width > 500 && rows.length > 1 && rows.at(-1).items.length === 1 && rows.at(-2).items.length > 1) {
    const last = rows.pop();
    rows.at(-1).items.push(last.items[0]);
  }
  const out = [];
  for (const row of rows) {
    if (!row.items.length) continue;
    const sum = row.items.reduce((s, i) => s + ratios[i], 0);
    const height = (width - gutter * (row.items.length - 1)) / sum;
    for (const i of row.items) out[i] = ratios[i] * height;
  }
  return out;
}

function galleryWidth(vw, mode) {
  if (vw <= 767) return vw * 0.88;
  return mode === 'inset' ? Math.min(vw * 0.92, MAX) : vw * 0.92;
}

// Lightbox frame: side margins of 3vw + 13px, about 60px of controls above and below.
function lightboxWidth(ratio, vp) {
  const boxW = vp.w - 2 * (0.03 * vp.w + 13);
  const boxH = vp.h - 60;
  return Math.min(boxW, boxH * ratio);
}

const rows = new Map();
for (const [slug, page] of Object.entries(pages)) {
  for (const section of page.sections) {
    if (section.type !== 'strips') continue;
    const ratios = section.items.map((item) => item.image.w / item.image.h);
    const perViewport = VIEWPORTS.map((vp) => thumbWidths(ratios, galleryWidth(vp.w, section.width), section.gutter, section.rowHeight));
    section.items.forEach((item, i) => {
      const { id, ext } = item.image;
      const { w, h } = actual[id] ?? item.image;
      const thumb = Math.max(...perViewport.map((widths) => widths[i]));
      const lightbox = section.lightbox ? Object.fromEntries(VIEWPORTS.map((vp) => [vp.name, lightboxWidth(ratios[i], vp)])) : null;
      const prev = rows.get(id);
      const row = prev ?? { id, page: '/' + slug, name: item.alt, ext, w, h, thumb: 0, laptop: 0, desktop: 0, large: 0 };
      row.thumb = Math.max(row.thumb, thumb);
      if (lightbox) for (const k of ['laptop', 'desktop', 'large']) row[k] = Math.max(row[k], lightbox[k]);
      rows.set(id, row);
    });
  }
}

const tier = (r) => {
  if (r.ext === 'gif') return 'animated gif';
  if (r.w < r.thumb * DENSITY * TOLERANCE) return '4 soft as thumbnail';
  if (r.w < r.laptop * DENSITY * TOLERANCE) return '3 soft in lightbox on a laptop';
  if (r.w < r.desktop * DENSITY * TOLERANCE) return '2 soft in lightbox on a desktop';
  return '1 retina';
};

const list = [...rows.values()].map((r) => ({
  ...r,
  tier: tier(r),
  // Width an upscale needs to reach to be Retina in the lightbox on a 1920 desktop.
  target: Math.ceil(Math.max(r.thumb, r.desktop) * DENSITY),
}));
list.sort((a, b) => a.page.localeCompare(b.page) || a.tier.localeCompare(b.tier));

fs.mkdirSync(root + 'reports', { recursive: true });
const csv = [
  'page,file,id,width,height,tier,thumb_css_px,lightbox_laptop_css_px,lightbox_desktop_css_px,target_width,scale_needed',
  ...list.map((r) =>
    [r.page, JSON.stringify(r.name ?? ''), r.id, r.w, r.h, r.tier, Math.round(r.thumb), Math.round(r.laptop), Math.round(r.desktop), r.target, (r.target / r.w).toFixed(2)].join(','),
  ),
].join('\n');
fs.writeFileSync(root + 'reports/image-audit.csv', csv + '\n');

const count = (items, key) => items.reduce((m, r) => ((m[key(r)] = (m[key(r)] ?? 0) + 1), m), {});
console.log('images', list.length);
console.log(count(list, (r) => r.tier));
const still = list.filter((r) => r.ext !== 'gif');
console.log('upscale factor to reach desktop lightbox retina:', count(still.filter((r) => r.tier[0] !== '1'), (r) => {
  const f = r.target / r.w;
  return f <= 1.25 ? '<=1.25x' : f <= 1.5 ? '<=1.5x' : f <= 2 ? '<=2x' : f <= 3 ? '<=3x' : '>3x';
}));
console.log('original widths:', count(still, (r) => (r.w >= 3000 ? '>=3000' : r.w >= 2500 ? '2500-2999' : r.w >= 2000 ? '2000-2499' : r.w >= 1500 ? '1500-1999' : r.w >= 1000 ? '1000-1499' : '<1000')));
console.log('wider than the 2500 rendition cap:', still.filter((r) => r.w > 2500).length);
const byPage = {};
for (const r of still) {
  const p = (byPage[r.page] ??= { total: 0, soft: 0, thumb: 0 });
  p.total++;
  if (r.tier[0] === '3' || r.tier[0] === '4') p.soft++;
  if (r.tier[0] === '4') p.thumb++;
}
console.log('\npage  total / soft on laptop lightbox / soft as thumbnail');
for (const [p, v] of Object.entries(byPage).sort((a, b) => b[1].soft / b[1].total - a[1].soft / a[1].total)) console.log(p.padEnd(34), String(v.total).padStart(3), String(v.soft).padStart(4), String(v.thumb).padStart(4));
