import React, { useState } from 'react';
import {
    Shield,
    AlertTriangle,
    CheckCircle2,
    Clock,
    Filter,
    Download,
    Terminal,
    Eye,
    Search,
    ChevronDown,
    Activity,
    RotateCcw
} from 'lucide-react';
import { AdminLog } from '../../types';

interface LogViewerProps {
    logs: AdminLog[];
}

const LogViewer: React.FC<LogViewerProps> = ({ logs }) => {
    const [filter, setFilter] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');

    const filteredLogs = logs.filter(log => {
        const matchesFilter = filter === 'All' || log.entity_type.toLowerCase() === filter.toLowerCase();
        const matchesSearch =
            log.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
            log.admin_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            log.details.toLowerCase().includes(searchQuery.toLowerCase());
        return matchesFilter && matchesSearch;
    });

    const handleExport = () => {
        const data = logs.map(l => `${l.timestamp},${l.admin_name},${l.action},${l.entity_type},${l.details}`).join('\n');
        const blob = new Blob([data], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `admin_audit_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Audit Trail Section */}
            <div className="bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden shadow-2xl">
                <div className="p-8 border-b border-zinc-900 flex flex-col md:flex-row md:items-center justify-between gap-6 bg-zinc-900/10">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-amber-500/10 text-amber-500 rounded-2xl border border-amber-500/20 ">
                            <Shield size={24} />
                        </div>
                        <div>
                            <h3 className="text-xl font-display font-black uppercase tracking-tighter">Imperial Audit Trail</h3>
                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mt-1">Immutable session history</p>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-4">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={14} />
                            <input
                                type="text"
                                placeholder="Search the scrolls..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="bg-zinc-900 border border-zinc-800 rounded-xl py-2.5 pl-10 pr-4 text-[10px] font-black uppercase text-white focus:border-amber-500 transition-all outline-none w-full md:w-48"
                            />
                        </div>
                        <div className="relative">
                            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={14} />
                            <select
                                value={filter}
                                onChange={(e) => setFilter(e.target.value)}
                                className="bg-zinc-900 border border-zinc-800 rounded-xl py-2.5 pl-10 pr-10 text-[10px] font-black uppercase text-zinc-400 focus:border-amber-500 transition-all outline-none appearance-none cursor-pointer"
                            >
                                <option value="All">All Entities</option>
                                <option value="inventory">Inventory</option>
                                <option value="cms">Architecture</option>
                                <option value="auth">Security</option>
                                <option value="user">Titans</option>
                                <option value="order">Orders</option>
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none" size={12} />
                        </div>
                        <button
                            onClick={handleExport}
                            className="px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-[10px] font-black uppercase flex items-center gap-2 hover:border-amber-500/50 hover:bg-black transition-all"
                        >
                            <Download size={14} /> Export
                        </button>
                    </div>
                </div>

                <div className="custom-scrollbar max-h-[600px] overflow-y-auto bg-black/20">
                    <div className="p-0">
                        {filteredLogs.length === 0 ? (
                            <div className="py-40 text-center text-zinc-800 flex flex-col items-center">
                                <Terminal size={64} className="mb-6 opacity-10 animate-pulse" />
                                <p className="text-[10px] font-black uppercase tracking-[0.4em]">Static Null: The scrolls are empty</p>
                                <button
                                    onClick={() => { setFilter('All'); setSearchQuery(''); }}
                                    className="mt-6 text-[9px] font-black uppercase tracking-widest text-amber-500/50 hover:text-amber-500 flex items-center gap-2"
                                >
                                    <RotateCcw size={12} /> Clear Filters
                                </button>
                            </div>
                        ) : (
                            filteredLogs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).map((log, i) => (
                                <div key={log.id} className={`p-6 flex flex-col md:flex-row md:items-center gap-6 ${i !== 0 ? 'border-t border-zinc-900' : ''} hover:bg-zinc-900/40 transition-all group relative overflow-hidden`}>
                                    {/* Accent line */}
                                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-amber-500 transform -translate-x-full group-hover:translate-x-0 transition-transform duration-500"></div>

                                    <div className="md:w-40 shrink-0">
                                        <div className="flex items-center gap-2 text-[10px] font-black text-zinc-500 uppercase font-mono mb-1">
                                            <Clock size={10} className="text-amber-500/50" /> {new Date(log.timestamp).toLocaleTimeString([], { hour12: false })}
                                        </div>
                                        <div className="text-[8px] text-zinc-700 font-mono uppercase tracking-tighter truncate">{log.id}</div>
                                    </div>

                                    <div className="flex-1">
                                        <div className="flex items-center gap-4">
                                            <div className="w-10 h-10 shrink-0 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-500 group-hover:border-amber-500/30 group-hover:bg-black transition-all shadow-inner">
                                                {log.entity_type === 'auth' ? <Shield size={16} /> :
                                                    log.entity_type === 'inventory' ? <Activity size={16} /> :
                                                        <Terminal size={16} />}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                                                    <span className="text-amber-500">{log.admin_name}</span>
                                                    <span className="text-zinc-400 group-hover:text-white transition-colors">{log.action}</span>
                                                </p>
                                                <p className="text-[11px] text-zinc-500 mt-1 font-medium leading-relaxed italic">{log.details || 'Imperial protocol executed.'}</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="hidden lg:flex items-center gap-3 px-4 py-2.5 bg-zinc-900/50 border border-zinc-800/50 rounded-2xl group-hover:border-zinc-700 transition-all">
                                        <div className="flex flex-col items-end">
                                            <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest leading-none mb-1">ENT_TYPE</span>
                                            <span className="text-[10px] font-black text-amber-500/80 uppercase">{log.entity_type}</span>
                                        </div>
                                        <div className="w-px h-6 bg-zinc-800/50"></div>
                                        <div className="flex flex-col">
                                            <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest leading-none mb-1">OBJ_ID</span>
                                            <span className="text-[10px] font-black text-white/40 uppercase font-mono">{log.entity_id?.slice(0, 8) || 'SYSTEM'}</span>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                <div className="p-8 bg-zinc-900/30 border-t border-zinc-900 flex items-center justify-between">
                    <div className="flex items-center gap-3 text-amber-500/40">
                        <AlertTriangle size={14} className="animate-pulse" />
                        <p className="text-[9px] font-black uppercase tracking-[0.3em]">Archival Logs are immutable. Purge via manual registry access only.</p>
                    </div>
                    <div className="text-[9px] font-black uppercase text-zinc-700 tracking-widest">
                        Records Processed: {filteredLogs.length}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default LogViewer;
