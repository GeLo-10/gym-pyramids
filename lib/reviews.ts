import { Review } from '../types';

export const MAX_REVIEW_PHOTOS = 6;
export const REVIEW_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
export const REVIEW_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

// Blanks, repeats and anything over the cap are dropped, keeping the order the
// admin chose so the cover stays at the front.
const tidy = (list: unknown[]): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of list) {
    const url = typeof entry === 'string' ? entry.trim() : '';
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= MAX_REVIEW_PHOTOS) break;
  }
  return out;
};

// Reviews that predate multiple photos only have image_url, so it is the
// fallback. Once a review carries a list, that list is the whole truth: the
// single-photo field is ignored, otherwise a photo the admin already removed
// would quietly reappear at the end of the gallery.
export function reviewPhotos(review: Partial<Review> | null | undefined): string[] {
  if (!review) return [];
  const list = Array.isArray(review.image_urls) ? review.image_urls : [];
  if (list.length > 0) return tidy(list);
  return tidy([review.image_url || '']);
}

// Saving writes both fields from the list the admin is looking at, so the cover
// can never disagree with the gallery, and removing every photo really clears
// the cover instead of leaving the last one behind.
export function withPhotos<T extends Partial<Review>>(review: T, photos: string[]): T & Partial<Review> {
  const list = tidy(photos);
  return { ...review, image_urls: list, image_url: list[0] || undefined };
}

export function validateReviewPhoto(file: File): string | null {
  if (!REVIEW_PHOTO_TYPES.includes(file.type)) return 'Photos must be JPG, PNG, WEBP or SVG format.';
  if (file.size > REVIEW_PHOTO_MAX_BYTES) return 'That photo is over 5 MB. Please pick a smaller one.';
  return null;
}
