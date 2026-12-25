// Meta (Facebook + Instagram) Pixel helper.
//
// The base Pixel code and Pixel ID live in index.html. These helpers only send
// the shopping events. Every call is guarded so an ad blocker, a slow network
// or a browser privacy setting can never break the store.

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

const send = (kind: 'track' | 'trackCustom', event: string, params?: Record<string, unknown>) => {
  try {
    window.fbq?.(kind, event, params);
  } catch (error) {
    console.warn(`[Meta Pixel] ${event} skipped:`, error);
  }
};

export const trackMeta = (event: string, params?: Record<string, unknown>) => {
  send('track', event, params);
};

export const trackMetaCustom = (event: string, params?: Record<string, unknown>) => {
  send('trackCustom', event, params);
};
