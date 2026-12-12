// Reads the frame size of every film on the Beauty Motion page (the "code" blocks in
// content/pages.json) and writes content/film-ratios.json, so a film's tile can take its
// proportions before the video loads. Needs ffmpeg and the films in public/media/files.
import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util';
const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const pages = JSON.parse(fs.readFileSync(path.join(root, 'content/pages.json'), 'utf8'));
const outPath = path.join(root, 'content/film-ratios.json');
const previous = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : {};
const srcs = new Set();
for (const page of Object.values(pages)) for (const section of page.sections) for (const block of section.blocks ?? []) if (block.kind === 'code') srcs.add(block.src);
const ratios = {}; const missing = [];
for (const src of [...srcs].sort()) {
  const file = path.join(root, 'public', decodeURIComponent(src));
  if (!fs.existsSync(file)) { missing.push(src); if (previous[src]) ratios[src] = previous[src]; continue; }
  // ffmpeg describes the input on stderr and exits with an error when given no output.
  const info = await run('ffmpeg', ['-hide_banner', '-i', file]).then((r) => r.stderr, (e) => e.stderr ?? '');
  const size = /Video:.*?\s(\d{2,5})x(\d{2,5})/.exec(info);
  if (!size) { missing.push(src); continue; }
  let [w, h] = [Number(size[1]), Number(size[2])];
  if (/rotation of -?(90|270)/.test(info)) [w, h] = [h, w];
  ratios[src] = Math.round((w / h) * 10000) / 10000;
}
fs.writeFileSync(outPath, JSON.stringify(ratios, null, 1) + '\n');
console.log('films', Object.keys(ratios).length, 'missing', missing.length); missing.forEach((m) => console.log('  ', m));
