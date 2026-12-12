'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';

type OpenFilm = (src: string, preview: HTMLVideoElement | null, resume: boolean) => void;
const FilmContext = createContext<OpenFilm>(() => {});

/**
 * Click-to-enlarge films (Beauty Motion). A tile plays a silent preview; opening it plays the
 * film with sound and controls in a dark overlay. Follows the custom script on the original site.
 */
export function FilmOverlayProvider({ children }: { children: React.ReactNode }) {
  const [src, setSrc] = useState<string | null>(null);
  const preview = useRef<{ video: HTMLVideoElement | null; resume: boolean } | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const open = useCallback<OpenFilm>((nextSrc, video, resume) => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    preview.current = { video, resume };
    video?.pause();
    setSrc(nextSrc);
  }, []);

  const close = useCallback(() => {
    setSrc(null);
    const { video, resume } = preview.current ?? { video: null, resume: false };
    if (video && resume) {
      video.muted = true;
      video.play().catch(() => {});
    }
    preview.current = null;
    previousFocus.current?.focus?.();
  }, []);

  useEffect(() => {
    if (!src) return;
    document.body.classList.add('overflow-hidden');
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('overflow-hidden');
      document.removeEventListener('keydown', onKey);
    };
  }, [src, close]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <FilmContext.Provider value={open}>
      {children}
      {mounted
        ? createPortal(
            <AnimatePresence>
              {src ? (
                <motion.div
                  key="film"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Video lightbox"
                  className="fixed inset-0 z-2147483647 box-border flex items-center justify-center bg-black/92 px-5 py-10"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={(event) => event.target === event.currentTarget && close()}
                >
                  <video className="block h-auto max-h-[80vh] w-auto max-w-[90vw] bg-black object-contain" src={src} controls playsInline autoPlay preload="metadata" />
                  <button ref={closeRef} type="button" className="absolute top-[15px] right-[22px] text-[38px] leading-normal text-white" aria-label="Close video" onClick={close}>
                    ×
                  </button>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </FilmContext.Provider>
  );
}

/** A film tile: "autoplay" tiles loop silently, "paused" tiles show a play badge. Both open the film. */
export function FilmTile({ src, mode }: { src: string; mode: 'autoplay' | 'paused' }) {
  const open = useContext(FilmContext);
  const videoRef = useRef<HTMLVideoElement>(null);
  const autoplay = mode === 'autoplay';

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    if (autoplay) video.play().catch(() => {});
    else video.pause();
  }, [autoplay]);

  const openFilm = () => {
    const video = videoRef.current;
    open(video?.currentSrc || src, video, autoplay);
  };

  return (
    <div
      className="relative w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#555]"
      role="button"
      tabIndex={0}
      aria-label="Open video"
      onClick={openFilm}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openFilm();
        }
      }}
    >
      <video ref={videoRef} className="block h-auto w-full" muted playsInline loop={autoplay} autoPlay={autoplay} preload="metadata" src={src} />
      {autoplay ? null : (
        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 flex size-16 -translate-1/2 items-center justify-center rounded-full bg-black/55 text-[25px] leading-normal text-white">
          ▶
        </span>
      )}
    </div>
  );
}
