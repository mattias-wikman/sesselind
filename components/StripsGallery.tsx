'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import type { StripsSectionData } from '@/lib/content';
import { imageSrc, imageSrcSet } from '@/lib/content';
import { EASE_DEFAULT, EASE_SWIFT } from './motion';
import { MEDIA_GAP } from './spacing';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

type Box = { x: number; y: number; width: number; height: number };
type Layout = { boxes: Box[]; height: number };

/**
 * Justified rows. Images are packed into rows at a target height, the way the original site
 * packs them, and each row is then scaled so it ends exactly on the right edge.
 */
function layoutStrips(ratios: number[], width: number, gutter: number, rowTargetHeight: number): Layout {
  const limit = width + gutter + 0.25 * rowTargetHeight;
  const rows: { items: number[]; rowWidth: number }[] = [{ items: [], rowWidth: 0 }];
  ratios.forEach((ratio, index) => {
    let row = rows[rows.length - 1];
    const w = Math.round(ratio * rowTargetHeight);
    if (row.rowWidth + w > limit) {
      row = { items: [], rowWidth: 0 };
      rows.push(row);
    }
    row.items.push(index);
    row.rowWidth += w;
  });
  // A single image left over on the last row joins the row above.
  if (width > 500 && rows.length > 1 && rows[rows.length - 1].items.length === 1 && rows[rows.length - 2].items.length > 1) {
    const last = rows.pop()!;
    rows[rows.length - 1].items.push(last.items[0]);
  }
  const boxes: Box[] = [];
  let y = 0;
  for (const row of rows) {
    // A first image wider than the row limit leaves an empty leading row; it takes no space.
    if (!row.items.length) continue;
    const ratioSum = row.items.reduce((sum, index) => sum + ratios[index], 0);
    const height = (width - gutter * (row.items.length - 1)) / ratioSum;
    let x = 0;
    for (const index of row.items) {
      const itemWidth = ratios[index] * height;
      boxes[index] = { x, y, width: itemWidth, height };
      x += itemWidth + gutter;
    }
    y += height + gutter;
  }
  return { boxes, height: Math.max(0, y - gutter) };
}

export function StripsGallery({ section, opening = false, afterMedia = false, beforeMedia = false }: { section: StripsSectionData; opening?: boolean; afterMedia?: boolean; beforeMedia?: boolean }) {
  const listRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  // Seconds each image waits before it appears; an image is hidden until it has an entry.
  const [revealDelay, setRevealDelay] = useState<Record<number, number>>({});
  const [active, setActive] = useState<number | null>(null);
  // Every gallery uses the site's one gap between images (the original's per-gallery gutter,
  // 10px on most pages and 16px on Overview, is no longer used).
  const { items, rowHeight } = section;
  const gutter = MEDIA_GAP;

  useIsoLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const ratios = items.map((item) => item.image.w / item.image.h);
    const run = () => setLayout(layoutStrips(ratios, list.getBoundingClientRect().width, gutter, rowHeight));
    run();
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, 175);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [items, gutter, rowHeight]);

  // Images appear as they approach the viewport. Those arriving together appear one after
  // another, 50ms apart, as on the original site.
  const laidOut = layout !== null;
  useEffect(() => {
    const list = listRef.current;
    if (!list || !laidOut) return;
    let count = 0;
    let reset = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        const batch: Record<number, number> = {};
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          batch[Number((entry.target as HTMLElement).dataset.index)] = (50 + count * 50) / 1000;
          count = Math.min(20, count + 1);
        }
        if (!Object.keys(batch).length) return;
        setRevealDelay((current) => ({ ...current, ...batch }));
        window.clearTimeout(reset);
        reset = window.setTimeout(() => (count = 0), 10);
      },
      { rootMargin: '100px 0px' },
    );
    Array.from(list.children).forEach((node) => observer.observe(node));
    return () => {
      observer.disconnect();
      window.clearTimeout(reset);
    };
  }, [items.length, laidOut]);

  // Keep the open image in the address bar (?itemId=…), as the original does.
  const setUrl = useCallback(
    (index: number | null, mode: 'push' | 'replace') => {
      const id = index === null ? null : items[index].itemId;
      const url = id ? `${window.location.pathname}?itemId=${id}` : window.location.pathname;
      window.history[mode === 'push' ? 'pushState' : 'replaceState']({}, '', url);
    },
    [items],
  );
  useEffect(() => {
    if (!section.lightbox) return;
    const sync = () => {
      const id = new URLSearchParams(window.location.search).get('itemId');
      const index = id ? items.findIndex((item) => item.itemId === id) : -1;
      setActive(index >= 0 ? index : null);
    };
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [items, section.lightbox]);

  const open = (index: number) => {
    setActive(index);
    setUrl(index, 'push');
  };
  const close = useCallback(() => {
    setActive(null);
    setUrl(null, 'push');
  }, [setUrl]);
  const activeRef = useRef<number | null>(null);
  activeRef.current = active;
  const step = useCallback(
    (delta: number) => {
      const current = activeRef.current;
      if (current === null) return;
      const next = (current + delta + items.length) % items.length;
      setActive(next);
      setUrl(next, 'replace');
    },
    [items.length, setUrl],
  );

  return (
    <section className="relative box-border flex items-center first:pt-(--header-height)">
      <div className="relative box-content flex w-full justify-center">
        <div className="w-full">
          {/* Every gallery has the same width: capped at the maximum page width, with the side
              padding outside it, so images share the header's edges on every page. A gallery
              that opens a page starts directly under the header. */}
          <div
            className={`mx-auto box-border max-w-[calc(var(--max-page-width)+2*var(--page-padding))] p-(--page-padding) max-md:px-(--mobile-gutter) ${
              section.width === 'full' ? 'max-md:py-(--mobile-gutter)' : ''
            } ${opening ? 'pt-0!' : afterMedia ? 'pt-(--media-gap)!' : ''} ${beforeMedia ? 'pb-0!' : ''}`}
          >
            <div className="relative w-full" ref={listRef} style={layout ? { height: layout.height } : undefined}>
              {items.map((item, index) => {
                const box = layout?.boxes[index];
                const delay = revealDelay[index];
                const img = (
                  <img
                    className="relative block size-full max-w-none object-cover object-center"
                    src={imageSrc(item.image, item.image.widths.find((w) => w >= 750) ?? undefined)}
                    srcSet={imageSrcSet(item.image)}
                    sizes={box ? `${Math.round(box.width)}px` : '500px'}
                    alt={item.alt}
                    loading="lazy"
                    decoding="async"
                  />
                );
                return (
                  <figure key={index} data-index={index} style={box ? { position: 'absolute', transform: `translate(${box.x}px, ${box.y}px)`, width: box.width } : undefined}>
                    <motion.div
                      className="relative block w-full overflow-hidden"
                      style={box ? { height: box.height } : undefined}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: delay === undefined ? 0 : 1 }}
                      transition={{ duration: 0, delay: delay ?? 0 }}
                    >
                      {section.lightbox ? (
                        <a
                          className="block h-full cursor-zoom-in"
                          href={item.itemId ? `?itemId=${item.itemId}` : '#'}
                          onClick={(event) => {
                            event.preventDefault();
                            open(index);
                          }}
                        >
                          {img}
                          <span className="sr-only">View fullsize</span>
                        </a>
                      ) : (
                        img
                      )}
                    </motion.div>
                  </figure>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <LightboxPortal>
        <AnimatePresence>{active !== null ? <Lightbox key="lightbox" section={section} index={active} onClose={close} onStep={step} /> : null}</AnimatePresence>
      </LightboxPortal>
    </section>
  );
}

/** Renders into <body> once the page is in the browser, so the lightbox sits above everything. */
function LightboxPortal({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? createPortal(children, document.body) : null;
}

const LIGHTBOX_BUTTON = 'box-border text-black opacity-75 transition-opacity duration-600 ease-soft hover:opacity-100';

function Lightbox({ section, index, onClose, onStep }: { section: StripsSectionData; index: number; onClose: () => void; onStep: (delta: number) => void }) {
  const item = section.items[index];
  const closeRef = useRef<HTMLButtonElement>(null);
  const [direction, setDirection] = useState(1);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    document.documentElement.classList.add('overflow-hidden');
    document.body.classList.add('overflow-hidden');
    closeRef.current?.focus();
    return () => {
      document.documentElement.classList.remove('overflow-hidden');
      document.body.classList.remove('overflow-hidden');
      previous?.focus?.();
    };
  }, []);

  const go = (delta: number) => {
    setDirection(delta);
    onStep(delta);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowRight') go(1);
      else if (event.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // On phones the next image slides in from the side it comes from; on larger screens it fades.
  const phone = typeof window !== 'undefined' && window.matchMedia('(max-width: 575px)').matches;

  return (
    <motion.div
      role="dialog"
      aria-label="Gallery"
      aria-modal="true"
      className="fixed inset-0 z-9999 box-border flex flex-col px-[3vw] py-[calc(3vw+20px)] select-none max-sm:px-[6vw] max-sm:py-[calc(6vw+20px)]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease: EASE_DEFAULT }}
    >
      <div className="absolute inset-0 bg-white opacity-90" />
      <div className="absolute inset-x-0 top-0 z-2 flex justify-end px-[1.5vw] pt-[1.5vw] max-sm:px-[3vw] max-sm:pt-[3vw]">
        <button ref={closeRef} type="button" className={`${LIGHTBOX_BUTTON} rounded-[0.15em] px-1.5 py-px`} aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 40 40" aria-hidden="true" className="block size-5 stroke-current stroke-[4px]">
            <path d="M4.3,35.7L35.7,4.3" />
            <path d="M4.3,4.3l31.4,31.4" />
          </svg>
        </button>
      </div>
      <div className="relative flex min-h-0 w-full flex-auto flex-col">
        <motion.div
          className="relative z-0 mx-[calc(3vw+13px)] box-border flex-auto cursor-grab touch-pan-y max-sm:mx-0"
          onPanEnd={(_, info) => {
            if (Math.abs(info.offset.x) > 40 && Math.abs(info.offset.x) > Math.abs(info.offset.y)) go(info.offset.x < 0 ? 1 : -1);
          }}
        >
          <motion.figure
            key={index}
            className="absolute inset-0"
            initial={{ opacity: 0, x: phone ? `${direction * 10}%` : 0 }}
            animate={{ opacity: 1, x: 0 }}
            transition={phone ? { duration: 0.25, ease: EASE_DEFAULT } : { duration: 0.4, ease: EASE_SWIFT }}
          >
            <img className="block size-full object-contain" src={imageSrc(item.image)} srcSet={imageSrcSet(item.image)} sizes="94vw" alt={item.alt} draggable={false} />
          </motion.figure>
        </motion.div>
        <div className="pointer-events-none absolute top-0 left-0 box-border flex size-full justify-between max-sm:hidden">
          <div className="pointer-events-auto z-1 flex flex-[1_0_auto] cursor-pointer items-center justify-start" onClick={() => go(-1)}>
            <button type="button" className={`${LIGHTBOX_BUTTON} relative h-6 w-[13px] p-0`} aria-label="Previous Slide">
              <svg viewBox="0 0 9 16" aria-hidden="true" className="block h-6 w-[13px] stroke-current stroke-1">
                <polyline fill="none" strokeMiterlimit="10" points="7.3,14.7 2.5,8 7.3,1.2 " />
              </svg>
            </button>
          </div>
          <div className="pointer-events-auto z-1 flex flex-[1_0_auto] cursor-pointer items-center justify-end" onClick={() => go(1)}>
            <button type="button" className={`${LIGHTBOX_BUTTON} relative h-6 w-[13px] p-0`} aria-label="Next Slide">
              <svg viewBox="0 0 9 16" aria-hidden="true" className="block h-6 w-[13px] stroke-current stroke-1">
                <polyline fill="none" strokeMiterlimit="10" points="1.7,1.2 6.5,8 1.7,14.7 " />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
