import { PrintedWork } from '../types';

export const MAX_PRINT_PHOTOS = 6;
export const MAX_PRINT_VIDEO_BYTES = 25 * 1024 * 1024;

export const PRINT_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/avif'];
// Only the formats a browser can play straight away. A .mov straight off a phone
// often cannot be played, so it is turned down here with a clear message rather
// than failing silently in the middle of the page.
export const PRINT_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg'];
export const PRINT_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.ogv', '.ogg'];

const clean = (url: unknown): string => (typeof url === 'string' ? url.trim() : '');

// A quick .mov can still be a real, playable file, so the name gets a second
// look when the browser reports no type at all, which is common on Windows.
export function looksLikeVideoFile(name: string, type: string): boolean {
  if (PRINT_VIDEO_TYPES.includes(type.toLowerCase())) return true;
  const lower = name.toLowerCase();
  return PRINT_VIDEO_EXTENSIONS.some(ext => lower.endsWith(ext));
}

export function isVideoUrl(url: unknown): boolean {
  const value = clean(url).toLowerCase().split('?')[0];
  return PRINT_VIDEO_EXTENSIONS.some(ext => value.endsWith(ext));
}

// Photos, without blanks or repeats, keeping the order the admin chose.
export function printPhotos(work: Partial<PrintedWork> | null | undefined): string[] {
  if (!work) return [];
  const list = Array.isArray(work.image_urls) ? work.image_urls : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of list) {
    const url = clean(entry);
    if (!url || seen.has(url) || isVideoUrl(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= MAX_PRINT_PHOTOS) break;
  }
  return out;
}

export function printVideo(work: Partial<PrintedWork> | null | undefined): string {
  return clean(work?.video_url);
}

// An entry is only worth showing if it says who it was for, what was printed
// and carries at least one photo or a video. Empty rows are dropped rather than
// leaving holes in the storefront.
export function validPrint(work: Partial<PrintedWork> | null | undefined): boolean {
  if (!work) return false;
  const name = clean(work.customer_name);
  const text = clean(work.printed_text);
  if (!name && !text) return false;
  return printPhotos(work).length > 0 || !!clean(work.video_url);
}

// Everything is tidied on the way in and saved, so a row the admin half filled
// can never reach the storefront and break the layout.
export function withPrint<T extends Partial<PrintedWork>>(work: T): T & PrintedWork {
  const photos = printPhotos(work);
  const video = clean(work.video_url);
  const rating = Number(work.rating);
  return {
    ...work,
    id: clean(work.id) || `print_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    customer_name: clean(work.customer_name) || 'Customer',
    printed_text: clean(work.printed_text),
    image_urls: photos,
    video_url: video || undefined,
    rating: Number.isFinite(rating) && rating >= 1 && rating <= 5 ? Math.round(rating) : undefined,
    is_enabled: work.is_enabled !== false,
    created_at: clean(work.created_at) || new Date().toISOString()
  };
}

// Drops anything unusable and sorts the newest first, which is how the
// storefront shows them.
export function listPrints(work: unknown): PrintedWork[] {
  if (!Array.isArray(work)) return [];
  return work
    .filter(validPrint)
    .map(withPrint)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export function validatePrintPhoto(file: File): string | null {
  if (!PRINT_PHOTO_TYPES.includes(file.type)) return 'Photos must be JPG, PNG, WEBP, AVIF or SVG format.';
  if (file.size > 5 * 1024 * 1024) return 'That photo is over 5 MB. Please pick a smaller one.';
  return null;
}

export function validatePrintVideo(file: File): string | null {
  if (!looksLikeVideoFile(file.name, file.type)) {
    return 'Videos must be MP4, WEBM or OGG. On a phone, share the clip as MP4 rather than MOV.';
  }
  if (file.size > MAX_PRINT_VIDEO_BYTES) return 'That video is over 25 MB. Please shorten it or record it at a lower quality.';
  return null;
}
