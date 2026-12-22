import React, { useCallback, useEffect, useState } from 'react';
import { Globe, Plus, Power, Search, ShieldBan, ShieldCheck, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';

export default function IpManagementPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState('whitelist');
  const [whitelist, setWhitelist] = useState([]);
  const [blacklist, setBlacklist] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [search, setSearch] = useState('');

  const [wlForm, setWlForm] = useState({ ip_address: '', description: '' });
  const [blForm, setBlForm] = useState({ ip_address: '', reason: '', duration_minutes: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadAll = useCallback(async () => {
    try {
      const params = search.trim() ? { search: search.trim() } : {};
      const [wRes, bRes, aRes] = await Promise.all([
        api.get('/whitelist', { params }),
        api.get('/blacklist', { params }),
        api.get('/ip-management/audit'),
      ]);
      setWhitelist(wRes.data || []);
      setBlacklist(bRes.data || []);
      setAuditLogs(aRes.data || []);
    } catch {
      addToast('Failed to load IP access lists.', 'error');
    }
  }, [search, addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const addWhitelist = async (e) => {
    e.preventDefault();
    try {
      await api.post('/whitelist', wlForm);
      setWlForm({ ip_address: '', description: '' });
      addToast('IP added to whitelist.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.response?.data?.detail || 'Invalid IPv4/IPv6 or duplicate entry.', 'error');
    }
  };

  const addBlacklist = async (e) => {
    e.preventDefault();
    try {
      await api.post('/blacklist', {
        ip_address: blForm.ip_address,
        reason: blForm.reason,
        duration_minutes: blForm.duration_minutes ? Number(blForm.duration_minutes) : null,
      });
      setBlForm({ ip_address: '', reason: '', duration_minutes: '' });
      addToast('IP added to blacklist.', 'warning');
      loadAll();
    } catch (err) {
      addToast(err.response?.data?.detail || 'Invalid IPv4/IPv6 or duplicate entry.', 'error');
    }
  };

  const toggleEntry = async (kind, entry) => {
    try {
      await api.patch(`/${kind}/${entry.id}`, { is_active: !entry.is_active });
      loadAll();
    } catch {
      addToast('Could not update entry.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/${deleteTarget.kind}/${deleteTarget.entry.id}`);
      addToast(`Removed ${deleteTarget.entry.ip_address}.`, 'info');
      setDeleteTarget(null);
      loadAll();
    } catch {
      addToast('Deletion failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#F0FFF5] flex items-center gap-2.5">
            <Globe className="w-6 h-6 text-[#64FFDA]" /> IP Access Control
          </h1>
          <p className="text-sm text-[#8FAF9D]">
            Precedence Policy: Active Blacklist overrides Whitelist (Fail-Closed). Supports IPv4, IPv6 &amp; CIDR ranges.
          </p>
        </div>

        <div className="flex rounded-lg border border-[#123D29] bg-[#050D09] p-1">
          <button
            type="button"
            onClick={() => setTab('whitelist')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === 'whitelist' ? 'bg-[#00FF88]/20 text-[#00FF88]' : 'text-[#8FAF9D] hover:text-[#F0FFF5]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" /> IP Whitelist ({whitelist.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('blacklist')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === 'blacklist' ? 'bg-[#FF1744]/20 text-[#FF1744]' : 'text-[#8FAF9D] hover:text-[#F0FFF5]'
            }`}
          >
            <ShieldBan className="w-3.5 h-3.5" /> IP Blacklist ({blacklist.length})
          </button>
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-[#8FAF9D] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search IPv4, IPv6, CIDR or reason..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#050D09] border border-[#123D29] text-xs text-[#F0FFF5] focus:border-[#00FF88] focus:outline-none"
        />
      </div>

      {tab === 'whitelist' && (
        <div className="space-y-4">
          {isAdmin && (
            <form onSubmit={addWhitelist} className="sentinel-panel rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                type="text"
                required
                value={wlForm.ip_address}
                onChange={(e) => setWlForm({ ...wlForm, ip_address: e.target.value })}
                placeholder="IPv4 / IPv6 / CIDR (e.g. 2001:db8::/32)"
                className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5] font-mono"
              />
              <input
                type="text"
                required
                value={wlForm.description}
                onChange={(e) => setWlForm({ ...wlForm, description: e.target.value })}
                placeholder="Trusted gateway or office description"
                className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]"
              />
              <button type="submit" className="sentinel-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg">
                <Plus className="w-4 h-4" /> Add to Whitelist
              </button>
            </form>
          )}

          <div className="sentinel-panel rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#020604]/70 text-[#8FAF9D] border-b border-[#123D29]">
                <tr>
                  <th className="py-3 px-4">IP / Network</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">State</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#123D29]/50">
                {whitelist.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-4 font-mono text-[#00FF88]">{item.ip_address}</td>
                    <td className="py-3 px-4 text-[#F0FFF5]">{item.description}</td>
                    <td className="py-3 px-4">{item.is_active ? 'Active' : 'Disabled'}</td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right space-x-2">
                        <button type="button" onClick={() => toggleEntry('whitelist', item)} className="p-1.5 rounded border border-[#123D29] text-[#8FAF9D] hover:text-[#FFB020]">
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget({ kind: 'whitelist', entry: item })} className="p-1.5 rounded border border-[#FF1744]/35 text-[#FF1744]">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {whitelist.length === 0 && (
                  <tr><td colSpan={4} className="py-8 text-center text-[#8FAF9D]">No whitelist entries.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'blacklist' && (
        <div className="space-y-4">
          {isAdmin && (
            <form onSubmit={addBlacklist} className="sentinel-panel rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <input
                type="text"
                required
                value={blForm.ip_address}
                onChange={(e) => setBlForm({ ...blForm, ip_address: e.target.value })}
                placeholder="Attacker IPv4/IPv6"
                className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5] font-mono"
              />
              <input
                type="text"
                required
                value={blForm.reason}
                onChange={(e) => setBlForm({ ...blForm, reason: e.target.value })}
                placeholder="Block reason"
                className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]"
              />
              <input
                type="number"
                min={1}
                value={blForm.duration_minutes}
                onChange={(e) => setBlForm({ ...blForm, duration_minutes: e.target.value })}
                placeholder="Duration mins (blank = permanent)"
                className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]"
              />
              <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF1744] hover:bg-rose-500 text-white font-semibold">
                <Plus className="w-4 h-4" /> Block IP
              </button>
            </form>
          )}

          <div className="sentinel-panel rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#020604]/70 text-[#8FAF9D] border-b border-[#123D29]">
                <tr>
                  <th className="py-3 px-4">Blocked IP</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Expiration</th>
                  <th className="py-3 px-4">State</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#123D29]/50">
                {blacklist.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-4 font-mono text-[#FF1744]">{item.ip_address}</td>
                    <td className="py-3 px-4 text-[#F0FFF5]">{item.reason}</td>
                    <td className="py-3 px-4 font-mono text-[#8FAF9D]">
                      {item.expires_at ? new Date(item.expires_at).toLocaleString() : 'Permanent'}
                    </td>
                    <td className="py-3 px-4">{item.is_active ? 'Blocked' : 'Inactive'}</td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right space-x-2">
                        <button type="button" onClick={() => toggleEntry('blacklist', item)} className="p-1.5 rounded border border-[#123D29] text-[#8FAF9D] hover:text-[#FFB020]">
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget({ kind: 'blacklist', entry: item })} className="p-1.5 rounded border border-[#FF1744]/35 text-[#FF1744]">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {blacklist.length === 0 && (
                  <tr><td colSpan={5} className="py-8 text-center text-[#8FAF9D]">No blacklist entries.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit History */}
      <div className="sentinel-panel rounded-xl p-5">
        <h2 className="text-sm font-semibold text-[#F0FFF5] mb-3">Administrative IP Audit History</h2>
        <div className="space-y-2 text-xs font-mono max-h-56 overflow-y-auto">
          {auditLogs.map((log) => (
            <div key={log.id} className="flex flex-wrap justify-between gap-2 p-2.5 rounded bg-[#020604]/55 border border-[#123D29]">
              <span className="text-[#64FFDA]">{log.action}</span>
              <span className="text-[#F0FFF5]">{JSON.stringify(log.details)}</span>
              <span className="text-[#8FAF9D]">{new Date(log.created_at).toLocaleString()}</span>
            </div>
          ))}
          {auditLogs.length === 0 && <p className="text-[#8FAF9D] font-sans">No IP audit changes recorded yet.</p>}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove IP Entry?"
        message={`Delete ${deleteTarget?.entry?.ip_address} from ${deleteTarget?.kind}?`}
        confirmLabel="Remove"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
