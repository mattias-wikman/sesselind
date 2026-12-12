'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { site } from '@/lib/content';
import { INSTAGRAM_PATH } from './InstagramPath';
import { EASE_SOFT } from './motion';

function InstagramIcon() {
  // Same crop as the original header icon: the 64-unit glyph scaled into a tight box.
  return (
    <svg viewBox="23 23 64 64" aria-hidden="true" className="block size-full fill-black">
      <g transform="scale(1.71875)">
        <path d={INSTAGRAM_PATH} />
      </g>
    </svg>
  );
}

/** One line of the burger icon. The two outer lines cross when the menu is open. */
const BUN = 'absolute inset-y-0 left-0 m-auto block h-px bg-black transition-[translate,rotate,scale,width] duration-250 ease-swift';

/** Fixed, transparent header. It tucks away while scrolling down and returns on scroll up. */
export function Header() {
  const pathname = usePathname().replace(/\/$/, '') || '/';
  const [menuOpen, setMenuOpen] = useState(false);
  const [shrink, setShrink] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => {
      const y = Math.max(0, window.scrollY);
      const height = headerRef.current?.offsetHeight ?? 0;
      if (y > lastY.current && y > height) setHidden(true);
      else if (y < lastY.current || y <= 0) setHidden(false);
      setShrink(y > 0);
      lastY.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    document.body.classList.toggle('overflow-hidden', menuOpen);
    return () => document.body.classList.remove('overflow-hidden');
  }, [menuOpen]);

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href);

  return (
    <>
      <header
        id="header"
        ref={headerRef}
        className={`fixed inset-x-0 top-0 z-10 transition-transform duration-140 ease-in-out ${hidden && !menuOpen ? '-translate-y-full' : ''}`}
      >
        <a
          href="#page"
          className="absolute top-0 -left-[9999px] focus:top-1 focus:left-(--page-padding) focus:z-3 focus:bg-black focus:px-4 focus:py-2 focus:text-white"
        >
          Skip to Content
        </a>
        <div
          className={`relative z-2 px-(--page-padding) transition-[padding] duration-140 ease-in-out compact:px-(--mobile-gutter) ${
            shrink ? 'py-[1.8vw] compact:py-[min(6vw,2vmax)]' : 'py-(--header-pad-y) compact:py-(--mobile-gutter)'
          }`}
        >
          {/* Capped like the page grid, so the title and icons share the content's edges on wide screens. */}
          <div className="relative mx-auto flex max-w-(--max-page-width) items-center">
            <div className="flex flex-[1_0_67%] items-center">
              <div className="mr-[2.5vw] flex-none compact:mr-0 compact:grow">
                <div className="text-(length:--title-size) leading-[1.4em] font-bold tracking-normal">
                  <Link href="/">{site.title}</Link>
                </div>
              </div>
              <div className="flex-auto compact:hidden">
                <nav className="inline-flex flex-wrap">
                  {site.nav.map((item) => (
                    <div key={item.href} className="text-[1rem] leading-[1.8em] font-normal tracking-normal not-last:mr-[1.5vw]">
                      <Link
                        href={item.href}
                        aria-current={isActive(item.href) ? 'page' : undefined}
                        // The current page is marked with a one-pixel line under its name.
                        className="block py-[0.1em] aria-[current=page]:bg-[linear-gradient(currentColor,currentColor)] aria-[current=page]:bg-size-[1px_1px] aria-[current=page]:bg-position-[0_calc(100%-0.1em)] aria-[current=page]:bg-repeat-x"
                      >
                        {item.label}
                      </Link>
                    </div>
                  ))}
                </nav>
              </div>
            </div>
            <div className="flex items-center justify-end compact:hidden">
              <a className="ml-[2.5vw] block size-5" href={site.instagram} target="_blank" rel="noopener" aria-label="Instagram">
                <InstagramIcon />
              </a>
            </div>
            <div className="hidden w-[50px] items-center justify-end compact:flex">
              <button
                type="button"
                className="relative inline-block px-1.5 py-px"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-label={menuOpen ? 'Close Menu' : 'Open Menu'}
              >
                <div className="relative flex size-[35px] items-center justify-center">
                  <div className="size-full">
                    <div className={`${BUN} ${menuOpen ? 'w-7 translate-x-[3.5px] -rotate-135' : 'w-full -translate-y-[5.5px]'}`} />
                    <div className={`${BUN} w-full scale-0`} />
                    <div className={`${BUN} ${menuOpen ? 'w-7 translate-x-[3.5px] rotate-135' : 'w-full translate-y-[5.5px]'}`} />
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Full-screen menu (phones and touch tablets) */}
      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            className="fixed inset-0 z-9 flex flex-col pt-(--header-height) text-center select-none"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: EASE_SOFT }}
          >
            <div className="absolute inset-0 bg-white" />
            <div className="relative flex flex-auto flex-col justify-center">
              <nav>
                {site.nav.map((item) => (
                  <div key={item.href} className="px-[4vw] leading-none font-normal">
                    <Link href={item.href} onClick={() => setMenuOpen(false)} className="mx-[5vw] my-[3vw] inline-flex text-[8.5vmin] sm:text-[6.6vmin] md:text-[6vmin]">
                      {item.label}
                    </Link>
                  </div>
                ))}
              </nav>
            </div>
            <div className="relative mx-5 mb-(--mobile-gutter) flex justify-center">
              <a className="mx-[7.5px] my-[15px] block size-[25px]" href={site.instagram} target="_blank" rel="noopener" aria-label="Instagram">
                <InstagramIcon />
              </a>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
