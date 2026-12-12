// Downloads every image and video referenced by the original site into public/media.
// Re-runnable: skips files that already exist. Writes content/media-manifest.json.
import fs from 'node:fs'; import path from 'node:path'; import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import crypto from 'node:crypto';
const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const media = JSON.parse(fs.readFileSync(path.join(root, 'content/source-media.json'), 'utf8'));
const manifestPath = path.join(root, 'content/media-manifest.json');
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : { images: {}, videos: {}, files: {} };
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
const errors = [];
const extFor = (buf) => buf.subarray(0, 4).toString('hex') === '89504e47' ? 'png' : buf.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'jpg' : buf.subarray(8, 12).toString() === 'WEBP' ? 'webp' : buf.subarray(0, 3).toString() === 'GIF' ? 'gif' : 'bin';
async function get(url) { for (let i = 0; i < 4; i++) { try { const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'image/jpeg,image/png,*/*;q=0.5' }, redirect: 'follow' }); if (!r.ok) throw new Error(r.status); return Buffer.from(await r.arrayBuffer()); } catch (e) { if (i === 3) throw e; await new Promise(r => setTimeout(r, 1500 * (i + 1))); } } }
// Originals live in originals/images. content/originals.json lists each one's page folder and
// name: a file already there is skipped, and a fetched one is saved there. An image the list
// does not know lands at the top level under its id.
const originalsPath = path.join(root, 'content/originals.json');
const originals = fs.existsSync(originalsPath) ? JSON.parse(fs.readFileSync(originalsPath, 'utf8')) : {};
const originalsDir = path.join(root, 'originals/images'); fs.mkdirSync(originalsDir, { recursive: true });
for (const dir of ['public/media/video', 'public/media/files']) fs.mkdirSync(path.join(root, dir), { recursive: true });
async function image(url) {
  const id = url.split('/').at(-2);
  if (originals[id] && fs.existsSync(path.join(originalsDir, originals[id]))) return;
  if (manifest.images[url] && fs.existsSync(path.join(originalsDir, path.basename(manifest.images[url].path)))) return;
  const buf = await get(url + '?format=original');
  const rel = `/media/images/${id}.${extFor(buf)}`;
  const filed = originals[id] && path.extname(originals[id]) === path.extname(rel) ? originals[id] : path.basename(rel);
  fs.mkdirSync(path.dirname(path.join(originalsDir, filed)), { recursive: true });
  fs.writeFileSync(path.join(originalsDir, filed), buf);
  manifest.images[url] = { path: rel, bytes: buf.length };
}
// Squarespace serves native video as HLS (MPEG-TS byte ranges, AES-128 with a public key URI).
// Fetch the highest-resolution rendition, decrypt and join the segments, then remux to MP4.
async function fetchRendition(base) {
  const master = (await get(base + '/playlist.m3u8')).toString();
  const variants = [...master.matchAll(/RESOLUTION=(\d+)x(\d+)[^\n]*\n(\S+)/g)].map(m => ({ w: +m[1], h: +m[2], url: m[3] })).sort((a, b) => b.w * b.h - a.w * a.h);
  const best = variants[0];
  const lines = (await get(best.url)).toString().split('\n').map(l => l.trim());
  let key = null, iv = null, range = null, seq = 0; const parts = [];
  for (const l of lines) {
    if (l.startsWith('#EXT-X-KEY')) { const uri = /URI="([^"]+)"/.exec(l)?.[1]; const ivHex = /IV=0x([0-9a-fA-F]+)/.exec(l)?.[1]; key = uri ? await get(uri) : null; iv = ivHex ? Buffer.from(ivHex.padStart(32, '0'), 'hex') : null; }
    else if (l.startsWith('#EXT-X-BYTERANGE')) { const [len, off] = l.split(':')[1].split('@').map(Number); range = { len, off }; }
    else if (l && !l.startsWith('#')) {
      const url = new URL(l, best.url).href; const headers = { 'User-Agent': UA };
      if (range) headers.Range = `bytes=${range.off}-${range.off + range.len - 1}`;
      const r = await fetch(url, { headers }); if (!r.ok) throw new Error('segment ' + r.status);
      let buf = Buffer.from(await r.arrayBuffer());
      if (key) { const ivUse = iv ?? Buffer.concat([Buffer.alloc(12), Buffer.from([seq >>> 24, seq >>> 16 & 255, seq >>> 8 & 255, seq & 255])]); const d = crypto.createDecipheriv('aes-128-cbc', key, ivUse); buf = Buffer.concat([d.update(buf), d.final()]); }
      parts.push(buf); range = null; seq++;
    }
  }
  return { ts: Buffer.concat(parts), w: best.w, h: best.h };
}
async function video(entry) {
  const [tpl] = entry.split('|'); const base = tpl.replace('/{variant}', ''); const id = base.split('/').at(-1);
  const rel = `/media/video/${id}.mp4`; const out = path.join(root, 'public', rel);
  if (!fs.existsSync(out)) {
    const { ts } = await fetchRendition(base);
    const tsPath = out + '.ts'; const tmp = out + '.part.mp4'; fs.writeFileSync(tsPath, ts);
    await run('ffmpeg', ['-y', '-loglevel', 'error', '-i', tsPath, '-c', 'copy', '-movflags', '+faststart', tmp], { maxBuffer: 1 << 24 });
    fs.renameSync(tmp, out); fs.rmSync(tsPath);
  }
  const poster = `/media/video/${id}.jpg`;
  if (!fs.existsSync(path.join(root, 'public', poster))) fs.writeFileSync(path.join(root, 'public', poster), await get(base + '/thumbnail'));
  manifest.videos[tpl] = { path: rel, poster, bytes: fs.statSync(out).size };
}
async function file(url) {
  const name = decodeURIComponent(url.split('/').pop()); const rel = `/media/files/${name}`; const out = path.join(root, 'public', rel);
  if (!fs.existsSync(out)) fs.writeFileSync(out, await get(url));
  manifest.files[url] = { path: rel, bytes: fs.statSync(out).size };
}
async function pool(items, n, fn, label) { let i = 0, done = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const it = items[i++]; try { await fn(it); } catch (e) { errors.push(`${label} ${it}: ${e.message}`); } if (++done % 50 === 0) { console.log(label, done, '/', items.length); fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1)); } } })); }
await pool(media.images, 8, image, 'images');
await pool(media.files, 3, file, 'files');
await pool(media.videos, 4, video, 'videos');
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
console.log('done', Object.keys(manifest.images).length, Object.keys(manifest.videos).length, Object.keys(manifest.files).length, 'errors', errors.length); errors.forEach(e => console.log(e));
