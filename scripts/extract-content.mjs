// Turns the archived page sources (source/html) into content/pages.json, the single
// content file the site renders from. Run after media:download and media:images.
import fs from 'node:fs'; import path from 'node:path'; import * as cheerio from 'cheerio';
const root = path.resolve(import.meta.dirname, '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const manifest = read('content/media-manifest.json'); const images = read('content/images.json');
const J = (s) => { try { return JSON.parse(s); } catch { return null; } };
const missing = new Set();
const img = (url, dims) => { const i = images[url]; if (!i) { missing.add(url); return null; } const [w, h] = (dims || `${i.w}x${i.h}`).split('x').map(Number); return { id: i.id, ext: i.ext, widths: i.widths, w, h }; };
const fileUrl = (src) => { const abs = new URL(src, 'https://www.sesselind.com').href; const f = manifest.files[abs]; if (!f) { missing.add(abs); return src; } return f.path; };
const pages = {};
for (const f of fs.readdirSync(path.join(root, 'source/html')).filter((f) => f.endsWith('.html'))) {
  const slug = f.replace('.html', ''); if (slug === 'overview') continue; // same page as the homepage
  const $ = cheerio.load(fs.readFileSync(path.join(root, 'source/html', f), 'utf8'));
  const page = { slug: slug === 'index' ? '' : slug, title: $('title').text().trim(), sections: [] };
  $('main section.page-section').each((_, sec) => {
    const $s = $(sec); const type = $s.attr('data-sqsp-section'); const styles = J($s.attr('data-current-styles')) || {};
    const height = (styles.sectionHeight || '').replace('section-height--', '');
    if (type === 'fluid-engine') {
      const $fe = $s.find('.fluid-engine'); const feClass = $fe.attr('class').split(/\s+/).find((c) => c.startsWith('fe-') );
      const css = ($s.find('[data-fluid-engine] > style').first().html() || '').replace(/\s+/g, ' ').trim();
      const o = { type: 'grid', id: feClass, height, customHeight: height === 'custom' ? styles.customSectionHeight ?? 0 : undefined, css, blocks: [] };
      $s.find('.fe-block').each((__, b) => {
        const $b = $(b); const id = $b.attr('class').split(/\s+/).find((c) => c.startsWith('fe-block-'));
        const kind = $b.find('[data-sqsp-block]').attr('data-sqsp-block'); const blk = { id, kind };
        if (kind === 'video') {
          const nv = $b.find('.sqs-native-video'); const s = J(nv.attr('data-config-settings')) || {}; const v = J(nv.attr('data-config-video'));
          const m = manifest.videos[v.alexandriaUrl]; if (!m) missing.add(v.alexandriaUrl);
          Object.assign(blk, { src: m?.path, poster: m?.poster, ratio: v.aspectRatio, autoplay: !!s.autoPlay, loop: !!s.loop, muted: !!s.muted, controls: s.controls || 'none' });
        } else if (kind === 'image') {
          const im = $b.find('img').first(); const a = $b.find('a.sqs-block-image-link');
          Object.assign(blk, { image: img(im.attr('data-src'), im.attr('data-image-dimensions')), alt: im.attr('alt') || '', href: a.attr('href') || undefined });
        } else if (kind === 'code') {
          const c = $b.find('.sesse-video'); Object.assign(blk, { mode: c.attr('data-mode'), src: fileUrl(c.find('video').attr('src')) });
        } else if (kind === 'text') {
          const $c = $b.find('.sqs-html-content'); $c.find('[data-rte-preserve-empty]').removeAttr('data-rte-preserve-empty'); $c.find('[class=""]').removeAttr('class');
          $c.find('a[href^="/s/"]').each((___, a) => { $(a).attr('href', fileUrl($(a).attr('href'))); });
          blk.html = $c.html().trim();
        } else if (kind === 'social-links') { blk.links = $b.find('a').map((___, a) => ({ href: $(a).attr('href'), label: $(a).attr('aria-label') })).get(); }
        o.blocks.push(blk);
      });
      page.sections.push(o);
    } else if (type === 'gallery') {
      const $g = $s.find('[data-controller^=Gallery]'); const props = J($g.attr('data-props')) || {};
      if ($g.attr('data-controller') === 'GalleryStrips') {
        page.sections.push({ type: 'strips', id: $s.attr('data-section-id'), gutter: props.gutter, rowHeight: props.rowHeight, width: props.width, lightbox: !!props.lightboxEnabled,
          items: $g.find('figure.gallery-strips-item').map((__, fg) => { const im = $(fg).find('img'); const a = $(fg).find('a'); return { image: img(im.attr('data-src'), im.attr('data-image-dimensions')), alt: im.attr('alt') || '', itemId: (a.attr('href') || '').replace('?itemId=', '') || undefined }; }).get() });
      } else { page.sections.push({ type: 'empty-gallery', id: $s.attr('data-section-id') }); }
    }
  });
  pages[page.slug] = page;
}
fs.writeFileSync(path.join(root, 'content/pages.json'), JSON.stringify(pages, null, 1));
console.log('pages', Object.keys(pages).length, 'missing media', missing.size); [...missing].forEach((m) => console.log('  ', m));
