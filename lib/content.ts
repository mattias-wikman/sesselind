import pagesJson from '@/content/pages.json';
import siteJson from '@/content/site.json';
import filmRatiosJson from '@/content/film-ratios.json';

export type ImageRef = { id: string; ext: 'webp' | 'gif'; widths: number[]; w: number; h: number };

export type VideoBlockData = { id: string; kind: 'video'; src: string; poster: string; ratio: number; autoplay: boolean; loop: boolean; muted: boolean; controls: 'none' | 'minimal' | 'full' };
export type ImageBlockData = { id: string; kind: 'image'; image: ImageRef; alt: string; href?: string };
export type CodeBlockData = { id: string; kind: 'code'; mode: 'autoplay' | 'paused'; src: string };
export type TextBlockData = { id: string; kind: 'text'; html: string };
export type SocialBlockData = { id: string; kind: 'social-links'; links: { href: string; label: string }[] };
export type Block = VideoBlockData | ImageBlockData | CodeBlockData | TextBlockData | SocialBlockData;

export type GridSectionData = { type: 'grid'; id: string; height: 'medium' | 'custom'; customHeight?: number; css: string; blocks: Block[] };
export type StripsItem = { image: ImageRef; alt: string; itemId?: string };
export type StripsSectionData = { type: 'strips'; id: string; gutter: number; rowHeight: number; width: 'full' | 'inset'; lightbox: boolean; items: StripsItem[] };
export type EmptyGallerySectionData = { type: 'empty-gallery'; id: string };
export type Section = GridSectionData | StripsSectionData | EmptyGallerySectionData;
export type Page = { slug: string; title: string; sections: Section[] };

export const pages = pagesJson as unknown as Record<string, Page>;
export const site = siteJson;

const filmRatios = filmRatiosJson as Record<string, number>;

/** Width / height of a Beauty Motion film, from content/film-ratios.json (pnpm media:films). */
export function filmRatio(src: string): number | undefined {
  return filmRatios[src];
}

/** Largest rendition, used as the plain `src`. */
export function imageSrc(image: ImageRef, width?: number): string {
  if (image.ext === 'gif') return `/media/images/${image.id}.gif`;
  const w = width ?? image.widths[image.widths.length - 1];
  return `/media/images/${image.id}-${w}.webp`;
}

export function imageSrcSet(image: ImageRef): string | undefined {
  if (image.ext === 'gif') return undefined;
  return image.widths.map((w) => `/media/images/${image.id}-${w}.webp ${w}w`).join(', ');
}
