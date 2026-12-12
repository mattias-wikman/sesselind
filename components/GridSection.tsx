import type { Block, GridSectionData } from '@/lib/content';
import { imageSrc, imageSrcSet, pages, site } from '@/lib/content';
import { FilmTile } from './FilmOverlay';
import { INSTAGRAM_PATH } from './InstagramPath';
import { VideoBlock } from './VideoBlock';

/**
 * On phones a grid can begin a few empty rows down. For a page's opening section those rows are
 * pulled back so the first block starts directly under the header, as on every other page.
 */
function leadingRowOffset(section: GridSectionData): string {
  const seen = new Set<string>();
  const mobileStarts: number[] = [];
  // Each block's first grid-area is its phone position; the second is the desktop one.
  for (const m of section.css.matchAll(/\.(fe-block-[\w]+)\s*\{\s*grid-area:\s*(\d+)\//g)) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    mobileStarts.push(Number(m[2]));
  }
  const empty = (mobileStarts.length ? Math.min(...mobileStarts) : 1) - 1;
  if (empty <= 0) return '';
  const row = Number(section.css.match(/grid-template-rows:\s*repeat\(\d+,\s*minmax\(([\d.]+)px/)?.[1] ?? 24);
  const gap = Number(section.css.match(/row-gap:\s*([\d.]+)px/)?.[1] ?? 0);
  return `@media (max-width: 767px) { .fluid-engine.${section.id} { margin-top: -${empty * (row + gap)}px; } }`;
}

/**
 * The phone grid has eight columns and nine gaps. A gap wider than about 35px cannot fit a phone
 * screen: the columns collapse and the blocks slide off the right edge. Those grids get the
 * standard 11px gap on phones, which puts the blocks back on the page margins.
 */
function phoneGapFix(section: GridSectionData): string {
  const gap = Number(section.css.match(/column-gap:\s*([\d.]+)px/)?.[1] ?? 0);
  if (gap <= 11) return '';
  // A gap wider than the page margin pushes the blocks inside it. Such a gap is held to the
  // margin's width on phones, so the outer blocks stay on the margin.
  const phoneGap = gap > 35 ? '11px' : `min(${gap}px, var(--sqs-mobile-site-gutter, 6vw))`;
  return `@media (max-width: 767px) { .fluid-engine.${section.id} { column-gap: ${phoneGap}; --grid-gutter: calc(var(--sqs-mobile-site-gutter, 6vw) - ${phoneGap}); } }`;
}

/**
 * A section laid out on the fluid grid. `section.css` carries every block's grid position for
 * phones and desktop; it targets the `fluid-engine`, `fe-block`, `sqs-block` and
 * `sqs-block-alignment-wrapper` class names, which is why those stay next to the Tailwind classes.
 */
export function GridSection({ section, opening = false }: { section: GridSectionData; opening?: boolean }) {
  const custom = section.height === 'custom';
  const pad = custom ? `calc(${section.customHeight ?? 0}vmax / 10)` : undefined;
  // A page that opens with media starts flush under the header; a text page keeps its spacing.
  const flush = opening && section.blocks.some((block) => block.kind === 'video' || block.kind === 'image' || block.kind === 'code');
  return (
    <section
      className={`relative box-border flex items-center first:pt-(--header-height) ${custom ? '' : 'min-h-[66vh]'}`}
      style={custom ? { minHeight: `${section.customHeight ?? 0}vh` } : undefined}
    >
      <div
        className={`relative box-content flex w-full justify-center ${custom ? '' : `pb-[6.6vmax] ${flush ? '' : 'pt-[6.6vmax]'}`}`}
        style={custom ? { paddingTop: flush ? 0 : pad, paddingBottom: pad } : undefined}
      >
        <div className="w-full">
          <style dangerouslySetInnerHTML={{ __html: section.css + phoneGapFix(section) + (flush ? leadingRowOffset(section) : '') }} />
          <div className={`fluid-engine ${section.id}`}>
            {section.blocks.map((block) => {
              const fill = block.kind === 'image' ? 'h-full' : '';
              return (
                <div key={block.id} className={`fe-block ${block.id}`}>
                  <div className={`sqs-block relative flex ${fill}`}>
                    <div className={`w-full min-w-0 ${fill}`}>
                      <BlockContent block={block} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Name for a link that wraps an image with no alt text: the title of the page it opens. */
function linkLabel(href: string): string | undefined {
  const title = pages[href.replace(/^\//, '')]?.title;
  return title?.replace(` — ${site.title}`, '');
}

function BlockContent({ block }: { block: Block }) {
  switch (block.kind) {
    case 'video':
      return <VideoBlock block={block} />;
    case 'image': {
      // The image sits inside its grid area at its own proportions, centred.
      const { image } = block;
      const img = (
        <img
          className="absolute inset-0 block size-full object-contain"
          src={imageSrc(image)}
          srcSet={imageSrcSet(image)}
          sizes="(max-width: 767px) 100vw, 25vw"
          width={image.w}
          height={image.h}
          alt={block.alt}
          loading="lazy"
          decoding="async"
        />
      );
      const fit = 'relative block flex-none overflow-hidden w-[min(100cqw,calc(100cqh*var(--ar-num)))] aspect-(--ar)';
      const style = { ['--ar' as string]: `${image.w} / ${image.h}`, ['--ar-num' as string]: image.w / image.h };
      return (
        <div className="sqs-block-alignment-wrapper flex size-full items-center justify-center [container-type:size]">
          {block.href ? (
            <a className={fit} style={style} href={block.href} aria-label={block.alt ? undefined : linkLabel(block.href)}>
              {img}
            </a>
          ) : (
            <div className={fit} style={style}>
              {img}
            </div>
          )}
        </div>
      );
    }
    case 'code':
      return <FilmTile src={block.src} mode={block.mode} />;
    case 'text':
      return <div className="rich-text" dangerouslySetInnerHTML={{ __html: block.html }} />;
    case 'social-links':
      return (
        <nav className="flex justify-center gap-[18px]">
          {block.links.map((link) => (
            <a key={link.href} className="block size-8" href={link.href} target="_blank" rel="noopener" aria-label={link.label}>
              <svg viewBox="0 0 64 64" aria-hidden="true" className="-m-4 block size-16 max-w-none fill-black">
                <path d={INSTAGRAM_PATH} />
              </svg>
            </a>
          ))}
        </nav>
      );
  }
}
