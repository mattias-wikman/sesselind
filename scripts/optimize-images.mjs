// Builds responsive WebP renditions of every original image into public/media/images.
// Originals stay in originals/images/<page>/<position>-<original name> and are never served;
// content/originals.json maps each image id to its file. Writes content/images.json.
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
const root = path.resolve(import.meta.dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'content/media-manifest.json'), 'utf8'));
const originals = JSON.parse(fs.readFileSync(path.join(root, 'content/originals.json'), 'utf8'));
const outDir = path.join(root, 'public/media/images'); fs.mkdirSync(outDir, { recursive: true });
const WIDTHS = [300, 500, 750, 1000, 1500, 2500];
const indexPath = path.join(root, 'content/images.json');
const previous = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : {};
const index = {}; const entries = Object.entries(manifest.images); let done = 0; const missing = [];
async function one([url, info]) {
  const file = path.basename(info.path); const id = file.replace(/\.\w+$/, ''); const ext = file.split('.').pop();
  // The original is in its page folder, or at the top level under its id when freshly downloaded.
  const src = [originals[id], file].filter(Boolean).map((rel) => path.join(root, 'originals/images', rel)).find((p) => fs.existsSync(p));
  if (!src) { missing.push(originals[id] ?? file); if (previous[url]) index[url] = previous[url]; return; }
  const meta = await sharp(src, { animated: ext === 'gif' }).metadata();
  const w = meta.width, h = meta.pageHeight || meta.height;
  if (ext === 'gif') {
    const dest = path.join(outDir, `${id}.gif`); if (!fs.existsSync(dest)) fs.copyFileSync(src, dest);
    index[url] = { id, w, h, ext: 'gif', widths: [] };
  } else {
    const widths = WIDTHS.filter(x => x < w); if (w <= 2500) widths.push(w);
    for (const width of widths) {
      const dest = path.join(outDir, `${id}-${width}.webp`);
      if (!fs.existsSync(dest)) await sharp(src).rotate().resize({ width }).webp({ quality: 86, alphaQuality: 100 }).toFile(dest);
    }
    index[url] = { id, w, h, ext: 'webp', widths };
  }
  if (++done % 100 === 0) console.log(done, '/', entries.length);
}
let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (i < entries.length) await one(entries[i++]); }));
// Written in the manifest's order so the file does not change between runs.
fs.writeFileSync(indexPath, JSON.stringify(Object.fromEntries(entries.filter(([url]) => index[url]).map(([url]) => [url, index[url]])), null, 1));
if (missing.length) console.log(`${missing.length} originals not found in originals/images (run pnpm media:download, or copy the folder across), e.g. ${missing[0]}`);
console.log('images', Object.keys(index).length);
