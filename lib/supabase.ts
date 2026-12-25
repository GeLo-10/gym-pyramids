import { createClient } from '@supabase/supabase-js';

// Connection details come from the environment so the repository holds no
// project-specific values. Copy .env.example to .env.local and fill it in.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'Missing Supabase configuration. Copy .env.example to .env.local and set ' +
    'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (Supabase dashboard, Project Settings, API).'
  );
}

// A request that never answers must not freeze the whole site on
// "Connecting to the Archives...". Fail after 15s and let the app continue
// with whatever it already has.
const fetchWithTimeout: typeof fetch = (input, init) => {
  if (init?.signal) return fetch(input, init);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
};

export const supabase = createClient(supabaseUrl, supabaseKey, {
  global: { fetch: fetchWithTimeout },
});
