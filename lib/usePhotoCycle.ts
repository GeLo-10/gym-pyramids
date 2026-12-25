// The photo slideshow shared by the shop cards and the product page. Photos
// move on their own until the customer comes near, the arrows sit outside the
// photo and wrap round, and a deliberate choice holds the slideshow still for a
// while so it never runs away from anyone.
import { useEffect, useRef, useState } from 'react';

const STEP_MS = 2200;
const HOLD_MS = 6000;

// Loads every photo of a product up front. Changing photo then becomes a swap
// between two pictures the browser already has in memory, instead of a blank
// frame while it waits for the next one to download. That wait is exactly what
// makes a slideshow feel like it is lagging behind.
export function usePreloadImages(urls: string[]) {
  const key = urls.filter(Boolean).join('|');
  useEffect(() => {
    for (const url of key ? key.split('|') : []) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
    }
  }, [key]);
}

export interface PhotoCycleOptions {
  // Whether the photos change by themselves. The shop says yes, so a customer
  // sees every colour of a product while browsing, without having to scroll to
  // it or touch anything. The product page says no, because the customer has
  // already chosen that product and is looking at it properly.
  auto?: boolean;
  // Whether the mouse resting on the photo stops it. Off in the shop, so the
  // colours keep revealing no matter where the cursor happens to be sitting.
  pauseOnHover?: boolean;
}

export function usePhotoCycle(count: number, options: PhotoCycleOptions = {}) {
  const { auto = true, pauseOnHover = true } = options;
  const [index, setIndex] = useState(0);
  const hovered = useRef(false);
  const touched = useRef(false);
  const pauseUntil = useRef(0);
  const calm = useRef(false);
  const enabled = count > 1;

  useEffect(() => {
    calm.current = typeof window !== 'undefined'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // A product can change under us, or a photo can be deleted, so the counter is
  // never allowed to point past the end.
  useEffect(() => {
    if (count > 0 && index >= count) setIndex(0);
  }, [count, index]);

  // The photos always move when auto is on. A setting that asks the computer to
  // calm animations down only makes the change between photos instant, it must
  // never switch the slideshow off, because moving photos is the whole point.
  useEffect(() => {
    if (!enabled || !auto) return;
    const timer = window.setInterval(() => {
      if (pauseOnHover && (hovered.current || touched.current)) return;
      if (Date.now() < pauseUntil.current) return;
      setIndex(i => (i + 1) % count);
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [count, enabled, auto, pauseOnHover]);

  return {
    index: count > 0 ? index % count : 0,
    count,
    enabled,
    calm: calm.current,
    step: (dir: 1 | -1) => {
      if (!enabled) return;
      pauseUntil.current = Date.now() + HOLD_MS;
      setIndex(i => (dir === 1 ? i + 1 : i - 1 + count) % count);
    },
    goTo: (i: number) => {
      if (i < 0 || i >= count) return;
      pauseUntil.current = Date.now() + HOLD_MS;
      setIndex(i);
    },
    hold: () => { pauseUntil.current = Date.now() + HOLD_MS; },
    bind: {
      onMouseEnter: () => { if (pauseOnHover) hovered.current = true; },
      onMouseLeave: () => { hovered.current = false; },
      onTouchStart: () => { touched.current = true; pauseUntil.current = Date.now() + HOLD_MS; },
      onPointerDown: () => { pauseUntil.current = Date.now() + HOLD_MS; }
    }
  };
}

export const PHOTO_STEP_MS = STEP_MS;
export const PHOTO_HOLD_MS = HOLD_MS;
