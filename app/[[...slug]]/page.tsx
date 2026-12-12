import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { pages } from '@/lib/content';
import { FilmOverlayProvider } from '@/components/FilmOverlay';
import { GridSection } from '@/components/GridSection';
import { isMediaSection } from '@/lib/media-rows';
import type { Section } from '@/lib/content';
import { StripsGallery } from '@/components/StripsGallery';

type Params = { slug?: string[] };

/** Sections made of images and video: galleries, and grid sections laid out as media rows. */
const isMedia = (section?: Section) => section?.type === 'strips' || (section?.type === 'grid' && isMediaSection(section));
export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return Object.keys(pages).map((slug) => ({ slug: slug ? [slug] : [] }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const page = pages[slug?.[0] ?? ''];
  if (!page) return {};
  return { title: page.title, alternates: { canonical: `/${page.slug}` }, openGraph: { title: page.title, url: `/${page.slug}` } };
}

export default async function Page({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const page = pages[slug?.[0] ?? ''];
  if (!page) notFound();
  // An empty gallery at the top of a page would only push the first images down; it is left out
  // so every page starts at the same height.
  const sections = page.sections.filter((section, index) => !(index === 0 && section.type === 'empty-gallery' && page.sections.length > 1));
  return (
    <FilmOverlayProvider>
      <article>
        {sections.map((section, index) => {
          // Two media sections in a row are spaced like the images inside them.
          const spacing = { opening: index === 0, afterMedia: isMedia(sections[index - 1]), beforeMedia: isMedia(sections[index + 1]) };
          if (section.type === 'grid') return <GridSection key={section.id} section={section} {...spacing} />;
          if (section.type === 'strips') return <StripsGallery key={section.id} section={section} {...spacing} />;
          // A gallery with no images still holds its place on the page.
          return (
            <section key={section.id} className="relative box-border flex items-center first:pt-(--header-height)">
              <div className="relative box-content flex w-full justify-center">
                <div className="w-full">
                  <div className="min-h-[100px]">
                    <div className="box-border max-w-full p-(--page-padding) max-md:p-(--mobile-gutter)" />
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </article>
    </FilmOverlayProvider>
  );
}
