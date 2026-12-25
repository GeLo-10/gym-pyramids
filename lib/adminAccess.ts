// Access levels for the admin dashboard.
//
// OWNERS can see and edit the "Owner Name" box in Settings. Each owner saves
// their own name to their own Supabase Auth account, so nobody else can change
// it — even another admin.
//
// The lists are read from the environment, not written into the source, so a
// checkout of this repository carries no one's email address:
//
//   VITE_OWNER_EMAILS=you@example.com              (comma separated for more)
//   VITE_EXTRA_ADMIN_EMAILS=helper@example.com     (limited admins)
//
// The admin_roles table in the database is the real lock once it exists; this
// list is the fallback used before that table is set up, or while signed out.
// Passwords are handled by Supabase Auth: every email has its own password.

const listFromEnv = (value?: string): string[] =>
    (value || '')
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean);

export const OWNER_EMAILS = listFromEnv(import.meta.env.VITE_OWNER_EMAILS);
export const EXTRA_ADMIN_EMAILS = listFromEnv(import.meta.env.VITE_EXTRA_ADMIN_EMAILS);

export const normalizeEmail = (email?: string | null): string =>
    (email || '').trim().toLowerCase();

export const isOwner = (email?: string | null): boolean =>
    OWNER_EMAILS.includes(normalizeEmail(email));

export const ADMIN_EMAILS = [
    ...OWNER_EMAILS,
    ...EXTRA_ADMIN_EMAILS.filter((email) => !OWNER_EMAILS.includes(normalizeEmail(email))),
];

export const isAllowedAdmin = (email?: string | null): boolean =>
    ADMIN_EMAILS.includes(normalizeEmail(email));

export const roleForEmail = (email?: string | null): 'owner' | 'admin' =>
    isOwner(email) ? 'owner' : 'admin';

export const getDisplayName = (email?: string | null): string =>
    isOwner(email) ? 'Owner' : 'Admin';

export type AdminRole = 'owner' | 'admin';

export type AdminRoleRow = {
    email: string;
    role: AdminRole;
    display_name?: string | null;
};

// Used when the admin_roles table is not set up yet (or while signed out).
export const fallbackAdminRows = (): AdminRoleRow[] => [
    ...OWNER_EMAILS.map((email) => ({ email, role: 'owner' as AdminRole, display_name: null })),
    ...EXTRA_ADMIN_EMAILS.map((email) => ({ email, role: 'admin' as AdminRole, display_name: null })),
];

export const findAdminRow = (email: string | null | undefined, rows: AdminRoleRow[]): AdminRoleRow | undefined =>
    rows.find((row) => normalizeEmail(row.email) === normalizeEmail(email));

export const ADMIN_DENIED_MESSAGE =
    'This email is not on the admin allowlist. Ask the site owner to add it.';
