'use client';

import { getImageProps } from 'next/image';
import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/ui/Icon';

/**
 * The app demo loop. It loads nothing until it is near the screen (preload="none" plus an observer that sets the
 * source), plays muted while visible and pauses when scrolled away. With reduced motion it never starts by itself:
 * the poster shows and the visitor can press play. A play/pause button is always there (WCAG 2.2.2).
 * The video has a voice-over: it starts muted (browsers only autoplay silent video), and the sound button turns it
 * on and starts the demo from the beginning, so the narration is heard from its first line.
 * The full-screen button does the same and shows the browser's own controls while full screen (on an iPhone,
 * where only the video itself can go full screen, it opens the system player).
 */
export function DemoVideo({
  src,
  poster,
  label,
  play,
  pause,
  soundOn,
  soundOff,
  fullscreen,
}: {
  src: string;
  poster: string;
  label: string;
  play: string;
  pause: string;
  soundOn: string;
  soundOff: string;
  fullscreen: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  // A <video> poster takes one URL, no srcset: the optimiser's 1080 px copy (sharp on a phone's 3x screen, enough for the
  // desktop frame) in AVIF or WebP, about a fifth of the 1440 px JPEG's weight.
  const posterSrc = getImageProps({ src: poster, alt: '', width: 540, height: 338 }).props.src;
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);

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
    // The browser's controls only while the video really is full screen (a browser may refuse or ignore the
    // request); the page's own buttons work the rest of the time. iPhone's system player has its own controls.
    const sync = () => {
      video.controls = document.fullscreenElement === video;
    };
    document.addEventListener('fullscreenchange', sync);
    return () => {
      io.disconnect();
      document.removeEventListener('fullscreenchange', sync);
    };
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

  function toggleSound() {
    const video = ref.current;
    if (!video) return;
    attach(video);
    if (video.muted) {
      video.muted = false;
      video.currentTime = 0;
      delete video.dataset.userPaused;
      void video.play().catch(() => {});
    } else {
      video.muted = true;
    }
    setSound(!video.muted);
  }

  function openFullscreen() {
    const video = ref.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!video) return;
    attach(video);
    // Full screen first, while the click still counts as the visitor's own action; then the demo from the start.
    if (video.requestFullscreen) void video.requestFullscreen().catch(() => video.webkitEnterFullscreen?.());
    else video.webkitEnterFullscreen?.();
    video.muted = false;
    video.currentTime = 0;
    delete video.dataset.userPaused;
    void video.play().catch(() => {});
  }

  const button = 'inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-sm hover:bg-black/55';

  return (
    <>
      <video
        ref={ref}
        poster={posterSrc}
        preload="none"
        muted
        loop
        playsInline
        aria-label={label}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        // Muting or unmuting from the browser's full-screen controls keeps the sound button in step.
        onVolumeChange={(e) => setSound(!e.currentTarget.muted)}
        onDoubleClick={openFullscreen}
        className="absolute inset-0 h-full w-full object-cover [&:fullscreen]:bg-black [&:fullscreen]:object-contain"
      />
      <div className="absolute right-3.5 bottom-3.5 flex gap-2">
        <button type="button" onClick={openFullscreen} aria-label={fullscreen} className={button}>
          <Icon name="fullscreen" size={24} />
        </button>
        <button type="button" onClick={toggleSound} aria-label={sound ? soundOff : soundOn} aria-pressed={sound} className={button}>
          <Icon name={sound ? 'volume_up' : 'volume_off'} fill size={22} />
        </button>
        <button type="button" onClick={toggle} aria-label={playing ? pause : play} className={button}>
          <Icon name={playing ? 'pause' : 'play_arrow'} fill size={24} />
        </button>
      </div>
    </>
  );
}
