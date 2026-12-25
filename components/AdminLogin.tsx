import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { ADMIN_DENIED_MESSAGE, findAdminRow } from '../lib/adminAccess';
import { loadAdminRoles } from '../lib/adminRoles';
import { Lock, Mail, Key, ShieldCheck, AlertCircle } from 'lucide-react';

interface AdminLoginProps {
    onLoginSuccess: () => void;
}

const AdminLogin: React.FC<AdminLoginProps> = ({ onLoginSuccess }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (error) throw error;

            // The owner-controlled access list is the real lock. Role alone
            // is never trusted — anyone could sign up and self-assign a role.
            const { rows } = await loadAdminRoles();
            const row = findAdminRow(data.user?.email, rows);
            if (!row) {
                await supabase.auth.signOut();
                throw new Error(ADMIN_DENIED_MESSAGE);
            }

            // Stamp the level from the list AFTER the check passes.
            const meta: Record<string, any> = { role: row.role };
            if (row.display_name && !(data.user as any)?.user_metadata?.display_name) {
                meta.display_name = row.display_name;
            }
            const currentRole = (data.user as any)?.user_metadata?.role;
            if (currentRole !== row.role || Object.keys(meta).length > 1) {
                const { error: roleError } = await supabase.auth.updateUser({ data: meta });
                if (roleError) throw roleError;
            }

            onLoginSuccess();
        } catch (err: any) {
            setError(err.message || 'The Archive rejected your credentials.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-xl">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-amber-500/10 blur-[120px] rounded-full animate-pulse"></div>
                <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-zinc-800/20 blur-[120px] rounded-full"></div>
            </div>

            <div className="relative w-full max-w-md p-8 mx-4">
                <div className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-8 backdrop-blur-md shadow-2xl">
                    <div className="flex flex-col items-center mb-8">
                        <div className="w-16 h-16 bg-amber-500/10 rounded-2xl flex items-center justify-center mb-4 border border-amber-500/20">
                            <Lock className="text-amber-500 w-8 h-8" />
                        </div>
                        <h2 className="text-2xl font-display font-black text-white tracking-[0.2em] uppercase">Sanctum Access</h2>
                        <p className="text-zinc-500 text-[10px] font-black tracking-[0.3em] uppercase mt-2">Administrative Verification Required</p>
                    </div>

                    <form onSubmit={handleLogin} className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                                <Mail size={12} className="text-amber-500/50" /> Admin Protocol
                            </label>
                            <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full bg-black border border-zinc-800 rounded-2xl p-4 text-white text-sm font-mono outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/20 transition-all"
                                placeholder="name@sanctum.com"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                                <Key size={12} className="text-amber-500/50" /> Access Key
                            </label>
                            <input
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full bg-black border border-zinc-800 rounded-2xl p-4 text-white text-sm font-mono outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500/20 transition-all"
                                placeholder="••••••••"
                            />
                        </div>

                        {error && (
                            <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 flex items-center gap-3 animate-shake">
                                <AlertCircle className="text-red-500 shrink-0" size={16} />
                                <p className="text-[10px] text-red-500 font-bold uppercase tracking-wider leading-relaxed">{error}</p>
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-5 bg-amber-500 hover:bg-amber-400 text-black font-black uppercase tracking-[0.2em] text-xs rounded-2xl transition-all shadow-xl shadow-amber-500/10 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed group"
                        >
                            {loading ? (
                                <div className="w-5 h-5 border-2 border-black/20 border-t-black rounded-full animate-spin"></div>
                            ) : (
                                <>
                                    <span>Verify Authentication</span>
                                    <ShieldCheck size={16} className="group-hover:translate-x-1 transition-transform" />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="mt-8 pt-8 border-t border-zinc-800/50 flex justify-center">
                        <p className="text-[9px] text-zinc-600 font-bold uppercase tracking-widest">Gym Pyramids Security Protocol v1.4</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminLogin;
