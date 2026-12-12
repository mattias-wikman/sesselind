// Takes upscaled images back into the site.
//
// originals/scale-up-first and originals/scale-up hold copies of the images that are too small.
// Upscale them and save the results over those copies (same folder, same name; a different
// extension or a suffix added by the upscaler is fine). Then run:
//
//   pnpm media:upscaled            apply every file that is now larger than its original
//   pnpm media:upscaled --dry-run  only list what would happen
//
// Each replaced original is first kept in originals/before-upscale.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const dryRun = process.argv.includes('--dry-run');
const originalsPath = path.join(root, 'content/originals.json');
const originals = JSON.parse(fs.readFileSync(originalsPath, 'utf8'));
const imagesDir = path.join(root, 'originals/images');
const backupDir = path.join(root, 'originals/before-upscale');
const renditionsDir = path.join(root, 'public/media/images');
const IMAGE = /\.(jpe?g|png|webp|tiff?|avif)$/i;

// page folder -> [{ id, stem }]
const byPage = {};
for (const [id, rel] of Object.entries(originals)) {
  const page = path.dirname(rel);
  (byPage[page] ??= []).push({ id, stem: path.basename(rel, path.extname(rel)).toLowerCase() });
}

const walk = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])) : []);
const size = async (file) => {
  const meta = await sharp(file).metadata();
  const turned = (meta.orientation ?? 1) >= 5;
  return turned ? { w: meta.height, h: meta.width } : { w: meta.width, h: meta.height };
};

const applied = [];
const waiting = [];
const problems = [];
for (const folder of ['scale-up-first', 'scale-up']) {
  const base = path.join(root, 'originals', folder);
  for (const file of walk(base)) {
    if (!IMAGE.test(file) || path.basename(file).startsWith('.')) continue;
    const page = path.relative(base, path.dirname(file));
    const stem = path.basename(file, path.extname(file)).toLowerCase();
    // Exact name first, else the longest original name this file's name begins with.
    const match = (byPage[page] ?? []).filter((o) => stem === o.stem || stem.startsWith(o.stem)).sort((a, b) => b.stem.length - a.stem.length)[0];
    const label = path.join(folder, page, path.basename(file));
    if (!match) {
      problems.push(`${label}: no original with this name in ${page}`);
      continue;
    }
    const current = path.join(imagesDir, originals[match.id]);
    const [now, next] = [await size(current), await size(file)];
    if (next.w <= now.w * 1.05) {
      waiting.push(label);
      continue;
    }
    if (Math.abs(next.w / next.h - now.w / now.h) / (now.w / now.h) > 0.01) {
      problems.push(`${label}: proportions changed (${now.w}x${now.h} to ${next.w}x${next.h}), not applied`);
      continue;
    }
    applied.push(`${label}: ${now.w}x${now.h} to ${next.w}x${next.h}`);
    if (dryRun) continue;
    const backup = path.join(backupDir, originals[match.id]);
    if (!fs.existsSync(backup)) {
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.copyFileSync(current, backup);
    }
    const rel = path.join(page, path.basename(current, path.extname(current)) + path.extname(file).toLowerCase());
    fs.copyFileSync(file, path.join(imagesDir, rel));
    if (rel !== originals[match.id]) fs.rmSync(current);
    originals[match.id] = rel;
    for (const rendition of fs.readdirSync(renditionsDir)) if (rendition.startsWith(match.id + '-') && rendition.endsWith('.webp')) fs.rmSync(path.join(renditionsDir, rendition));
  }
}

console.log(`${dryRun ? 'would apply' : 'applied'}: ${applied.length}`);
applied.forEach((line) => console.log('  ' + line));
console.log(`not upscaled yet: ${waiting.length}`);
if (problems.length) {
  console.log(`problems: ${problems.length}`);
  problems.forEach((line) => console.log('  ' + line));
}
if (!dryRun && applied.length) {
  fs.writeFileSync(originalsPath, JSON.stringify(originals, null, 1));
  const run = (script) => execFileSync(process.execPath, [path.join(root, 'scripts', script)], { cwd: root, stdio: 'inherit' });
  run('optimize-images.mjs'); // rebuilds the renditions that were removed
  run('extract-content.mjs'); // refreshes the sizes the pages list
  run('audit-images.mjs');
}
