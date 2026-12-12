'use client';

import React, { useState, useEffect } from 'react';
import {
  Users,
  ShieldBan,
  ShieldCheck,
  MessageCircle,
  Search,
  RefreshCw,
  Phone,
  Mail,
  Calendar,
  Download,
  Film,
  X,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';

export interface CustomerGeneration {
  id: string;
  userId: string | null;
  templateId: string;
  title: string;
  coupleNames: string;
  status: string;
  videoUrl: string;
  thumbnailUrl: string;
  customerName?: string;
  customerPhone?: string;
  createdAt: string;
  completedAt?: string | null;
}

export interface CustomerRecord {
  id: string;
  fullName: string;
  username: string;
  phone: string;
  email: string;
  role: string;
  isBanned: boolean;
  downloadsCount: number;
  completedDownloadsCount: number;
  generations: CustomerGeneration[];
  createdAt: string;
  lastSignInAt: string | null;
}

export default function CustomersPanel() {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [allGenerations, setAllGenerations] = useState<CustomerGeneration[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'banned'>('all');
  const [subView, setSubView] = useState<'customers' | 'downloads'>('customers');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [defaultWhatsappMsg, setDefaultWhatsappMsg] = useState(
    'Hello {name}, welcome to My Invitation! Your account registration is successful. You can now create royal wedding & celebration video invitations.'
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem('my_invitation_whatsapp_template');
      if (saved) setDefaultWhatsappMsg(saved);
    } catch (_) {}
  }, []);

  const fetchCustomers = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/customers');
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const data = await res.json();
      setCustomers(data.customers || []);
      setAllGenerations(data.allGenerations || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load customers');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  const handleToggleBan = async (customer: CustomerRecord) => {
    const nextBanned = !customer.isBanned;
    const actionLabel = nextBanned ? 'BAN' : 'UNBAN';
    if (!confirm(`Are you sure you want to ${actionLabel} "${customer.fullName}" (${customer.phone || customer.username})?`)) {
      return;
    }

    setTogglingId(customer.id);
    try {
      const res = await fetch(`/api/customers/${customer.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isBanned: nextBanned }),
      });
      const data = await res.json();
      if (res.ok) {
        setCustomers((prev) =>
          prev.map((c) => (c.id === customer.id ? { ...c, isBanned: nextBanned } : c))
        );
        if (selectedCustomer?.id === customer.id) {
          setSelectedCustomer((prev) => (prev ? { ...prev, isBanned: nextBanned } : null));
        }
      } else {
        alert(data.error || 'Failed to update ban status');
      }
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setTogglingId(null);
    }
  };

  const buildWhatsAppLink = (phone: string, name: string) => {
    const digits = (phone || '').replace(/\D/g, '');
    const formattedPhone = digits.length === 10 ? `91${digits}` : digits;
    const personalizedMsg = defaultWhatsappMsg.replace(/\{name\}/gi, name || 'Customer');
    return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(personalizedMsg)}`;
  };

  const formatDate = (iso?: string | null) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const filteredCustomers = customers.filter((c) => {
    if (statusFilter === 'active' && c.isBanned) return false;
    if (statusFilter === 'banned' && !c.isBanned) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredGenerations = allGenerations.filter((g) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (g.title || '').toLowerCase().includes(q) ||
      (g.coupleNames || '').toLowerCase().includes(q) ||
      (g.customerName || '').toLowerCase().includes(q) ||
      (g.customerPhone || '').toLowerCase().includes(q) ||
      (g.templateId || '').toLowerCase().includes(q)
    );
  });

  const activeCount = customers.filter((c) => !c.isBanned).length;
  const bannedCount = customers.filter((c) => c.isBanned).length;
  const totalDownloads = allGenerations.length;

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#13131D] border border-[#232334]">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>Total Customers</span>
            <Users className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-white">{customers.length}</p>
        </div>

        <div className="p-4 rounded-2xl bg-[#13131D] border border-[#232334]">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>Active Accounts</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400">{activeCount}</p>
        </div>

        <div className="p-4 rounded-2xl bg-[#13131D] border border-[#232334]">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>Banned Accounts</span>
            <ShieldBan className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400">{bannedCount}</p>
        </div>

        <div className="p-4 rounded-2xl bg-[#13131D] border border-[#232334]">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
            <span>All Video Downloads</span>
            <Download className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-2xl font-bold text-purple-300">{totalDownloads}</p>
        </div>
      </div>

      {/* Default WhatsApp Welcome Message Configurator */}
      <div className="p-4 rounded-2xl bg-[#13131D] border border-emerald-500/25 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
            <MessageCircle className="w-4 h-4" />
            <span>Default WhatsApp Registration Success Message</span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">Use {'{name}'} to insert customer name</span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={defaultWhatsappMsg}
            onChange={(e) => {
              setDefaultWhatsappMsg(e.target.value);
              try {
                localStorage.setItem('my_invitation_whatsapp_template', e.target.value);
              } catch (_) {}
            }}
            className="flex-1 px-3 py-2 rounded-xl bg-[#191926] border border-[#2A2A40] focus:border-emerald-500 text-xs text-white outline-none"
          />
        </div>
      </div>

      {/* Controls & Sub-tabs */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-4 rounded-2xl bg-[#13131D] border border-[#232334]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSubView('customers')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              subView === 'customers'
                ? 'bg-amber-500 text-black font-bold'
                : 'bg-[#181824] text-slate-400 hover:text-white border border-[#26263A]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Customer Directory ({customers.length})
          </button>

          <button
            onClick={() => setSubView('downloads')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              subView === 'downloads'
                ? 'bg-purple-500 text-white font-bold'
                : 'bg-[#181824] text-slate-400 hover:text-white border border-[#26263A]'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            All Video Downloads ({allGenerations.length})
          </button>

          {subView === 'customers' && (
            <div className="flex items-center gap-1 bg-[#181824] p-1 rounded-xl border border-[#26263A] ml-0 sm:ml-2">
              {(['all', 'active', 'banned'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition-all ${
                    statusFilter === st
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, username..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[#181824] border border-[#26263A] focus:border-amber-500 text-xs text-white outline-none"
            />
          </div>
          <button
            onClick={fetchCustomers}
            className="p-2 rounded-xl bg-[#181824] border border-[#26263A] text-slate-400 hover:text-white"
            title="Refresh customers list"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Content */}
      {isLoading ? (
        <div className="py-20 text-center text-slate-400 space-y-3">
          <div className="w-9 h-9 mx-auto rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
          <p className="text-xs">Loading registered customers & video downloads...</p>
        </div>
      ) : subView === 'customers' ? (
        filteredCustomers.length === 0 ? (
          <div className="py-16 text-center bg-[#13131D] rounded-2xl border border-[#232334] text-slate-400 text-xs">
            No customers found matching the filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {filteredCustomers.map((c) => (
              <div
                key={c.id}
                className={`p-4 rounded-2xl border transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  c.isBanned
                    ? 'bg-rose-950/15 border-rose-500/35'
                    : 'bg-[#13131D] border-[#232334] hover:border-amber-500/30'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${
                      c.isBanned
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {(c.fullName || 'U').charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-white truncate">{c.fullName}</h3>
                      <span className="text-[11px] font-mono text-slate-400">@{c.username || 'user'}</span>
                      {c.isBanned ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold">
                          BANNED
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-amber-400" />
                        <span className="font-mono">{c.phone || 'No phone'}</span>
                      </span>
                      {c.email && (
                        <span className="flex items-center gap-1.5 text-slate-400">
                          <Mail className="w-3.5 h-3.5 text-slate-500" />
                          <span>{c.email}</span>
                        </span>
                      )}
                      <span className="flex items-center gap-1.5 text-slate-400">
                        <Calendar className="w-3.5 h-3.5 text-slate-500" />
                        <span>Joined: {formatDate(c.createdAt)}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {/* Individual Downloads Button */}
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(c)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/35 text-purple-200 text-xs font-semibold transition-all"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{c.downloadsCount} Videos</span>
                  </button>

                  {/* Manual WhatsApp Send Button */}
                  {c.phone ? (
                    <a
                      href={buildWhatsAppLink(c.phone, c.fullName)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 text-xs font-semibold transition-all"
                      title="Open WhatsApp with default registration welcome message"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp Msg</span>
                    </a>
                  ) : (
                    <span className="px-3 py-2 rounded-xl bg-[#1A1A26] text-slate-500 text-xs border border-[#26263A]">
                      No Phone
                    </span>
                  )}

                  {/* Ban / Unban Button */}
                  <button
                    type="button"
                    disabled={togglingId === c.id}
                    onClick={() => handleToggleBan(c)}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border disabled:opacity-50 ${
                      c.isBanned
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-black border-emerald-400'
                        : 'bg-rose-500/15 hover:bg-rose-600 text-rose-300 hover:text-white border-rose-500/40'
                    }`}
                  >
                    {c.isBanned ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{togglingId === c.id ? 'Updating...' : 'Unban'}</span>
                      </>
                    ) : (
                      <>
                        <ShieldBan className="w-3.5 h-3.5" />
                        <span>{togglingId === c.id ? 'Updating...' : 'Ban User'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* All Video Downloads / Generations View */
        <div className="bg-[#13131D] rounded-2xl border border-[#232334] overflow-hidden">
          {filteredGenerations.length === 0 ? (
            <div className="py-16 text-center text-slate-400 text-xs">
              No generated or downloaded videos recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#20202E]">
              {filteredGenerations.map((g) => (
                <div
                  key={g.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white truncate">{g.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          g.status === 'completed'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                            : g.status === 'failed'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {g.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                      <span>Customer: <strong className="text-amber-300">{g.customerName}</strong></span>
                      {g.customerPhone && <span className="font-mono">Phone: {g.customerPhone}</span>}
                      <span className="font-mono text-[11px]">Template: {g.templateId}</span>
                      <span>{formatDate(g.createdAt)}</span>
                    </div>
                  </div>
                  {g.videoUrl && (
                    <a
                      href={g.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-black border border-amber-500/40 text-xs font-semibold transition-all shrink-0 self-start sm:self-center"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Video</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Individual Customer Video Downloads Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-2xl bg-[#13131D] rounded-2xl border border-[#2B2B3E] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 border-b border-[#242436] flex items-center justify-between bg-[#161622]">
              <div>
                <h3 className="font-playfair text-base font-bold text-white">
                  {selectedCustomer.fullName} — Video Downloads ({selectedCustomer.generations.length})
                </h3>
                <p className="text-xs text-slate-400">
                  @{selectedCustomer.username} • {selectedCustomer.phone || 'No phone'}
                </p>
              </div>
              <button
                onClick={() => setSelectedCustomer(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {selectedCustomer.generations.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  This customer has not generated or downloaded any videos yet.
                </div>
              ) : (
                selectedCustomer.generations.map((g) => (
                  <div
                    key={g.id}
                    className="p-3.5 rounded-xl bg-[#181826] border border-[#26263A] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-bold text-white truncate">{g.title}</p>
                      <p className="text-[11px] text-slate-400 font-mono">
                        {g.templateId} • {g.status} • {formatDate(g.createdAt)}
                      </p>
                    </div>
                    {g.videoUrl && (
                      <a
                        href={g.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-bold text-[11px] shrink-0"
                      >
                        View Video
                      </a>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

