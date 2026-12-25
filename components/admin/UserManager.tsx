import React, { useState } from 'react';
import {
    Users,
    Shield,
    ShieldAlert,
    Ban,
    CheckCircle2,
    Search,
    History,
    MoreVertical,
    Mail,
    Phone,
    Trophy,
    UserPlus,
    X,
    Trash2,
    Save
} from 'lucide-react';
import { User } from '../../types';
import { dbCustomers, dbUsers } from '../../database';

interface UserManagerProps {
    users: User[];
    onUpdate: (users: User[]) => void;
}

const UserManager: React.FC<UserManagerProps> = ({ users, onUpdate }) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [isAddingUser, setIsAddingUser] = useState(false);
    const [newCustomer, setNewCustomer] = useState({
        name: '',
        phone: '',
        email: '',
        password: '',
        role: 'customer',
    });
    const [saving, setSaving] = useState(false);

    const filteredUsers = users.filter(u =>
        u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const fail = (e: unknown, what: string) =>
        alert(`${what} failed: ${(e as any)?.message || 'Please try again.'}`);

    // These buttons used to change only the screen, not the database. Every
    // change now writes to customer_accounts first, then refreshes the list.
    const toggleBan = async (user: User) => {
        const status: User['status'] = user.status === 'active' ? 'banned' : 'active';
        try {
            await dbUsers.update(user.id, { status });
            onUpdate(users.map(u => u.id === user.id ? { ...u, status } : u));
        } catch (e) { fail(e, 'Ban / restore'); }
    };

    const updateRole = async (user: User, role: User['role']) => {
        if (user.role === role) return;
        try {
            await dbUsers.update(user.id, { role });
            onUpdate(users.map(u => u.id === user.id ? { ...u, role } : u));
        } catch (e) { fail(e, 'Role change'); }
    };

    const handleDelete = async (user: User) => {
        if (!window.confirm(`Delete ${user.name}? This cannot be undone.`)) return;
        try {
            await dbUsers.delete(user.id);
            onUpdate(users.filter(u => u.id !== user.id));
        } catch (e) { fail(e, 'Delete'); }
    };

    const handleAddUser = async () => {
        if (!newCustomer.name || !newCustomer.phone || !newCustomer.password) {
            alert('Name, phone and password are required.');
            return;
        }
        setSaving(true);
        try {
            const identity = await dbCustomers.signup(
                newCustomer.name,
                newCustomer.email,
                newCustomer.phone,
                newCustomer.password,
            );
            if (newCustomer.role !== 'customer') {
                await dbUsers.update(identity.id, { role: newCustomer.role as User['role'] });
            }
            onUpdate(await dbUsers.getAll());
            setNewCustomer({ name: '', phone: '', email: '', password: '', role: 'customer' });
            setIsAddingUser(false);
        } catch (e) { fail(e, 'Add customer'); }
        finally { setSaving(false); }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* User Controls */}
            <div className="bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden shadow-2xl">
                <div className="p-8 border-b border-zinc-900 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-900/10">
                    <div>
                        <h3 className="text-xl font-display font-black uppercase tracking-tighter">Titans Registry</h3>
                        <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold font-mono">Total Population: {users.length}</p>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                            <input
                                type="text"
                                placeholder="Find a titan..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="bg-zinc-900 border border-zinc-800 rounded-xl py-2.5 pl-12 pr-6 text-sm focus:border-amber-500 outline-none transition-all w-full md:w-80"
                            />
                        </div>
                        <button
                            onClick={() => setIsAddingUser(true)}
                            className="bg-amber-500 text-black p-2.5 rounded-xl hover:scale-105 transition-all shadow-lg shadow-amber-500/20"
                        >
                            <UserPlus size={20} />
                        </button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-zinc-900 bg-zinc-900/20">
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-400">Titan</th>
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-400">Divine Role</th>
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-400">Status</th>
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-400">Ascension Date</th>
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-400">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredUsers.map(user => (
                                <tr key={user.id} className="border-b border-zinc-900 hover:bg-zinc-900/10 transition-colors group">
                                    <td className="p-6">
                                        <div className="flex items-center gap-4">
                                            <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-500 group overflow-hidden">
                                                {user.avatar ? <img src={user.avatar} className="w-full h-full object-cover" /> : <Users size={20} />}
                                            </div>
                                            <div>
                                                <p className="text-sm font-bold text-white uppercase tracking-wider">{user.name}</p>
                                                <p className="text-[10px] text-zinc-500 font-mono italic">{user.email}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="p-6">
                                        <select
                                            value={user.role}
                                            onChange={(e) => updateRole(user, e.target.value as User['role'])}
                                            className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-amber-500/80 focus:border-amber-500 outline-none cursor-pointer"
                                        >
                                            <option value="admin">Admin</option>
                                            <option value="manager">Manager</option>
                                            <option value="editor">Editor</option>
                                            <option value="customer">Customer</option>
                                        </select>
                                    </td>
                                    <td className="p-6 text-[10px] font-black uppercase tracking-widest">
                                        {user.status === 'active' ? (
                                            <span className="text-green-500 flex items-center gap-2">
                                                <CheckCircle2 size={14} /> Active
                                            </span>
                                        ) : (
                                            <span className="text-red-500 flex items-center gap-2">
                                                <Ban size={14} /> Banished
                                            </span>
                                        )}
                                    </td>
                                    <td className="p-6 text-zinc-500 font-mono text-xs">
                                        {new Date(user.created_at).toLocaleDateString()}
                                    </td>
                                    <td className="p-6">
                                        <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button
                                                onClick={() => toggleBan(user)}
                                                className={`p-2 rounded-xl transition-all ${user.status === 'active' ? 'text-red-500 hover:bg-red-500/10' : 'text-green-500 hover:bg-green-500/10'}`}
                                                title={user.status === 'active' ? 'Banish' : 'Restore'}
                                            >
                                                <Ban size={18} />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(user)}
                                                className="p-2 text-zinc-600 hover:text-red-400 transition-all"
                                                title="Delete"
                                            >
                                                <Trash2 size={18} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Add User Modal */}
            {isAddingUser && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
                    <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={() => setIsAddingUser(false)}></div>
                    <div className="relative w-full max-w-md bg-zinc-950 border border-zinc-900 rounded-[2.5rem] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
                        <div className="p-8 border-b border-zinc-900 bg-zinc-900/30 flex items-center justify-between">
                            <h3 className="text-xl font-display font-black uppercase tracking-tighter">Ascend New Titan</h3>
                            <button onClick={() => setIsAddingUser(false)} className="p-2 hover:bg-zinc-900 rounded-xl transition-all">
                                <X size={20} />
                            </button>
                        </div>
                        <div className="p-8 space-y-6">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 ml-1">Name</label>
                                <input
                                    type="text"
                                    value={newCustomer.name}
                                    onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm font-bold focus:border-amber-500 outline-none transition-all shadow-inner"
                                    placeholder="Enter full name"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 ml-1">Phone (needed to log in)</label>
                                <input
                                    type="tel"
                                    value={newCustomer.phone}
                                    onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm font-mono focus:border-amber-500 outline-none transition-all shadow-inner"
                                    placeholder="01xxxxxxxxx"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 ml-1">Email (optional)</label>
                                <input
                                    type="email"
                                    value={newCustomer.email}
                                    onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm font-mono focus:border-amber-500 outline-none transition-all shadow-inner"
                                    placeholder="titan@gympyramids.com"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 ml-1">Password</label>
                                <input
                                    type="password"
                                    value={newCustomer.password}
                                    onChange={(e) => setNewCustomer({ ...newCustomer, password: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm font-mono focus:border-amber-500 outline-none transition-all shadow-inner"
                                    placeholder="Give this to the customer"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500 ml-1">Initial Role</label>
                                <select
                                    value={newCustomer.role}
                                    onChange={(e) => setNewCustomer({ ...newCustomer, role: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-xs font-black uppercase tracking-[0.2em] focus:border-amber-500 outline-none transition-all appearance-none cursor-pointer"
                                >
                                    <option value="customer">Customer</option>
                                    <option value="editor">Editor</option>
                                    <option value="manager">Manager</option>
                                    <option value="admin">Admin</option>
                                </select>
                            </div>
                        </div>
                        <div className="p-8 border-t border-zinc-900 bg-zinc-900/10 flex gap-4">
                            <button
                                onClick={handleAddUser}
                                disabled={saving}
                                className="flex-1 py-4 bg-amber-500 text-black font-black uppercase tracking-widest text-xs rounded-2xl hover:scale-105 transition-all shadow-xl shadow-amber-500/20 flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                <Save size={16} /> {saving ? 'Saving...' : 'Confirm Ascension'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default UserManager;
