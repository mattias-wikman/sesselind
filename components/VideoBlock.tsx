'use client';

import { useEffect, useRef, useState } from 'react';
import type { VideoBlockData } from '@/lib/content';

/** Shown while a started video is hovered or paused. */
const REVEAL = 'opacity-0 transition-opacity duration-400 ease-in-out group-data-started:group-hover:opacity-100 group-data-started:group-data-paused:opacity-100';

/**
 * Self-hosted replacement for the hosted video player.
 * - controls "none": bare video. Autoplaying ones loop silently, the others play on click.
 * - controls "minimal": centre play button while paused and a thin seek bar.
 * - controls "full": the browser's own controls.
 * Autoplaying videos only load and run while they are near the viewport.
 */
export function VideoBlock({ block }: { block: VideoBlockData }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [progress, setProgress] = useState(0);
  const userPaused = useRef(false);
  const minimal = block.controls === 'minimal';
  const full = block.controls === 'full';

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !block.autoplay) return;
    video.muted = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!userPaused.current) video.play().catch(() => {});
        } else {
          video.pause();
        }
      },
      { rootMargin: '200px 0px' },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [block.autoplay]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      userPaused.current = false;
      video.play().catch(() => {});
    } else {
      userPaused.current = true;
      video.pause();
    }
  };

  const seek = (event: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    video.currentTime = (Number(event.target.value) / 100) * video.duration;
    setProgress(Number(event.target.value));
  };

  return (
    <div className="group relative max-w-full cursor-pointer overflow-hidden" data-playing={playing || undefined} data-paused={!playing || undefined} data-started={started || undefined} style={{ aspectRatio: block.ratio }}>
      <video
        ref={videoRef}
        className="absolute inset-0 block size-full object-contain"
        src={block.src}
        poster={block.poster}
        muted={block.muted}
        loop={block.loop}
        playsInline
        controls={full}
        preload={block.autoplay ? 'none' : 'metadata'}
        onClick={full ? undefined : toggle}
        onPlay={() => {
          setPlaying(true);
          setStarted(true);
        }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={minimal ? (e) => setProgress(e.currentTarget.duration ? (e.currentTarget.currentTime / e.currentTarget.duration) * 100 : 0) : undefined}
      />
      {minimal ? (
        <>
          {/* Soft shade along the top edge, behind where a title would sit. */}
          <div className={`pointer-events-none absolute inset-x-0 top-0 z-1 h-[15%] bg-[linear-gradient(180deg,rgb(0_0_0/0.3),rgb(0_0_0/0.1)_50%,transparent)] ${REVEAL}`} />
          <button
            type="button"
            className="absolute top-1/2 left-1/2 z-2 size-20 -translate-1/2 rounded-full bg-black/50 p-[15px] text-white opacity-90 transition-opacity duration-300 group-data-playing:invisible group-data-playing:opacity-0"
            onClick={toggle}
            aria-label="Play"
            tabIndex={playing ? -1 : 0}
          >
            <svg viewBox="0 0 72 72" aria-hidden="true" className="m-px block size-12 fill-current">
              <path d="M24.2842 54.7435V17.2559L55.5238 36.0025L24.2842 54.7435Z" />
            </svg>
          </button>
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-0 z-2 flex items-end px-5 pb-[16.5px] group-data-started:group-hover:pointer-events-auto group-data-started:group-data-paused:pointer-events-auto ${REVEAL}`}
          >
            <input
              type="range"
              className="seek-bar mt-[3px] h-3.5 flex-1 cursor-pointer p-0"
              min={0}
              max={100}
              step={0.01}
              value={progress}
              onChange={seek}
              aria-label="Seek"
              style={{ ['--value' as string]: `${progress}%` }}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
