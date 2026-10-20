'use client';

import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/ui/Icon';

/**
 * The app demo loop. It loads nothing until it is near the screen (preload="none" plus an observer that sets the
 * source), plays muted while visible and pauses when scrolled away. With reduced motion it never starts by itself:
 * the poster shows and the visitor can press play. A play/pause button is always there (WCAG 2.2.2).
 */
export function DemoVideo({ src, poster, label, play, pause }: { src: string; poster: string; label: string; play: string; pause: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  /** Attaches the file the first time it is needed (set on the element, so it is there before play() runs). */
  const attach = (video: HTMLVideoElement) => {
    if (video.getAttribute('src')) return;
    video.src = src;
    video.preload = 'auto';
  };

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          attach(video);
          if (!still && !video.dataset.userPaused) void video.play().catch(() => {});
        } else if (!video.paused) {
          video.pause();
        }
      },
      { rootMargin: '200px 0px' },
    );
    io.observe(video);
    return () => io.disconnect();
    // attach only reads `src`, which never changes for a mounted player.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle() {
    const video = ref.current;
    if (!video) return;
    attach(video);
    if (video.paused) {
      delete video.dataset.userPaused;
      void video.play().catch(() => {});
    } else {
      video.dataset.userPaused = '1';
      video.pause();
    }
  }

  return (
    <>
      <video
        ref={ref}
        poster={poster}
        preload="none"
        muted
        loop
        playsInline
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="absolute inset-0 h-full w-full object-cover"
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? pause : play}
        className="absolute right-3.5 bottom-3.5 inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm hover:bg-black/55"
      >
        <Icon name={playing ? 'pause' : 'play_arrow'} fill size={24} />
      </button>
    </>
  );
}
