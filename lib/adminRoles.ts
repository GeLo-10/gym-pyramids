import { supabase } from './supabase';
import { AdminRole, AdminRoleRow, fallbackAdminRows } from './adminAccess';

export type RolesResult = { rows: AdminRoleRow[]; fromTable: boolean };

/**
 * Reads the owner/admin list. Supabase RLS lets an admin read only their own
 * row; owners can read all of them. Before ADMIN_ROLES.sql is run (or while
 * signed out) the request fails and we fall back to the built-in owner email.
 */
export const loadAdminRoles = async (): Promise<RolesResult> => {
    const { data, error } = await supabase
        .from('admin_roles')
        .select('email,role,display_name')
        .order('email');
    if (error || !data) return { rows: fallbackAdminRows(), fromTable: false };
    return { rows: data as AdminRoleRow[], fromTable: true };
};

export const addAdminRole = async (email: string, role: AdminRole, displayName: string) => {
    const { error } = await supabase.from('admin_roles').upsert({
        email: email.trim().toLowerCase(),
        role,
        display_name: displayName.trim() || null,
    });
    if (error) throw error;
};

export const setAdminRole = async (email: string, role: AdminRole) => {
    const { error } = await supabase.from('admin_roles').update({ role }).eq('email', email);
    if (error) throw error;
};

export const removeAdminRole = async (email: string) => {
    const { error } = await supabase.from('admin_roles').delete().eq('email', email);
    if (error) throw error;
};
