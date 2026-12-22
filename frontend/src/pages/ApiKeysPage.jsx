import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  KeyRound,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';

const ALL_PERMS = ['demo:read', 'demo:write', 'metrics:read', '*'];

export default function ApiKeysPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const canMutate = user?.role !== 'VIEWER';

  const [keys, setKeys] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: '',
    permissions: ['demo:read', 'demo:write'],
    rate_limit: 100,
    expires_in_days: 90,
  });

  const [revealedKey, setRevealedKey] = useState(null);
  const [copied, setCopied] = useState(false);
  const [usageData, setUsageData] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  const loadKeys = useCallback(async () => {
    try {
      const params = { page, page_size: 10 };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      const res = await api.get('/keys', { params });
      setKeys(res.data.items || []);
      setTotal(res.data.total || 0);
    } catch {
      addToast('Failed to load API keys.', 'error');
    }
  }, [page, search, statusFilter, addToast]);

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/keys', form);
      setRevealedKey(res.data);
      setShowCreate(false);
      setForm({ name: '', permissions: ['demo:read', 'demo:write'], rate_limit: 100, expires_in_days: 90 });
      addToast('API key generated. Copy the secret now — it will not be shown again.', 'success');
      loadKeys();
    } catch (err) {
      addToast(err.response?.data?.detail || 'Could not generate API key.', 'error');
    }
  };

  const togglePermission = (perm) => {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm],
    }));
  };

  const handleToggleActive = async (key) => {
    try {
      await api.patch(`/keys/${key.id}`, { is_active: !key.is_active });
      addToast(`API key ${key.key_prefix} ${key.is_active ? 'deactivated' : 'activated'}.`, 'info');
      loadKeys();
    } catch {
      addToast('Failed to update key state.', 'error');
    }
  };

  const handleRotate = async (key) => {
    try {
      const res = await api.post(`/keys/${key.id}/rotate`);
      setRevealedKey(res.data);
      addToast('API key rotated. Copy the new secret immediately.', 'success');
      loadKeys();
    } catch {
      addToast('Failed to rotate key.', 'error');
    }
  };

  const handleRevoke = async (key) => {
    try {
      await api.delete(`/keys/${key.id}`);
      addToast(`API key ${key.key_prefix} permanently revoked.`, 'warning');
      loadKeys();
    } catch {
      addToast('Failed to revoke key.', 'error');
    }
  };

  const handleInspectUsage = async (key) => {
    try {
      const res = await api.get(`/keys/${key.id}/usage`);
      setUsageData(res.data);
    } catch {
      addToast('Could not fetch key usage.', 'error');
    }
  };

  const copySecret = () => {
    if (!revealedKey?.raw_key) return;
    navigator.clipboard?.writeText(revealedKey.raw_key);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#F0FFF5]">API Key Lifecycle Management</h1>
          <p className="text-sm text-[#8FAF9D]">Issue hashed gateway keys, scoped permissions, expiration &amp; instant rotation</p>
        </div>
        {canMutate && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            data-magnetic
            className="sentinel-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm"
          >
            <Plus className="w-4 h-4" /> Generate API Key
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="sentinel-panel rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#8FAF9D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by key name or prefix..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-xs text-[#F0FFF5] focus:border-[#00FF88] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-xs text-[#F0FFF5]"
        >
          <option value="">All Statuses</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>
      </div>

      {/* Keys Table */}
      <div className="sentinel-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#020604]/70 text-[#8FAF9D] border-b border-[#123D29]">
              <tr>
                <th className="py-3 px-4">Key Name</th>
                <th className="py-3 px-4">Masked Key</th>
                <th className="py-3 px-4">Permissions</th>
                <th className="py-3 px-4">Rate Limit</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Expires</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123D29]/50">
              {keys.map((k) => (
                <tr key={k.id} className="hover:bg-[#003D25]/20">
                  <td className="py-3 px-4 font-semibold text-[#F0FFF5]">{k.name}</td>
                  <td className="py-3 px-4 font-mono text-[#64FFDA]">{k.masked_key}</td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-1">
                      {(k.permissions || []).map((p) => (
                        <span key={p} className="px-1.5 py-0.5 rounded bg-[#003D25]/50 border border-[#123D29] font-mono text-[10px] text-[#F0FFF5]">
                          {p}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono">{k.rate_limit}/min</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        k.is_active ? 'bg-[#00FF88]/15 text-[#00FF88]' : 'bg-[#FF1744]/15 text-[#FF1744]'
                      }`}
                    >
                      {k.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#8FAF9D]">
                    {k.expires_at ? new Date(k.expires_at).toLocaleDateString() : 'Never'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleInspectUsage(k)}
                        title="View Key Usage"
                        className="p-1.5 rounded border border-[#123D29] text-[#8FAF9D] hover:text-[#64FFDA]"
                      >
                        <Activity className="w-3.5 h-3.5" />
                      </button>
                      {canMutate && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(k)}
                            title={k.is_active ? 'Deactivate' : 'Activate'}
                            className="p-1.5 rounded border border-[#123D29] text-[#8FAF9D] hover:text-[#FFB020]"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'Rotate API Key Secret?',
                                message: `Rotating ${k.name} (${k.key_prefix}) immediately invalidates the old credential.`,
                                confirmLabel: 'Rotate Key',
                                danger: false,
                                run: () => handleRotate(k),
                              })
                            }
                            title="Rotate Key"
                            className="p-1.5 rounded border border-[#123D29] text-[#8FAF9D] hover:text-[#00FF88]"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: 'Revoke & Delete API Key?',
                                message: `This permanently revokes ${k.name} and deletes its access record.`,
                                confirmLabel: 'Revoke Key',
                                danger: true,
                                run: () => handleRevoke(k),
                              })
                            }
                            title="Revoke Key"
                            className="p-1.5 rounded border border-[#FF1744]/35 text-[#FF1744] hover:bg-[#FF1744]/15"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {keys.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#8FAF9D]">
                    No API keys match the selected criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-[#123D29] flex items-center justify-between text-xs text-[#8FAF9D]">
          <span>Total keys: {total}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-2.5 py-1 rounded border border-[#123D29] disabled:opacity-40"
            >
              Prev
            </button>
            <span className="px-2 py-1 font-mono">Page {page}</span>
            <button
              type="button"
              disabled={page * 10 >= total}
              onClick={() => setPage((p) => p + 1)}
              className="px-2.5 py-1 rounded border border-[#123D29] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Create Key Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020604]/80 backdrop-blur-md p-4">
          <div className="sentinel-panel w-full max-w-md rounded-xl p-6 shadow-panel border border-[#123D29]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 font-display font-bold text-[#F0FFF5]">
                <KeyRound className="w-5 h-5 text-[#00FF88]" /> Issue New API Key
              </div>
              <button type="button" onClick={() => setShowCreate(false)} className="text-[#8FAF9D] hover:text-[#00FF88]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 text-xs">
              <div>
                <label className="block text-[#8FAF9D] mb-1">Key Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Orders Microservice Key"
                  className="w-full px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-sm text-[#F0FFF5] focus:border-[#00FF88] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#8FAF9D] mb-1">Requests / Minute</label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={form.rate_limit}
                    onChange={(e) => setForm({ ...form, rate_limit: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-sm text-[#F0FFF5]"
                  />
                </div>
                <div>
                  <label className="block text-[#8FAF9D] mb-1">Expires (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={form.expires_in_days}
                    onChange={(e) => setForm({ ...form, expires_in_days: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-sm text-[#F0FFF5]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[#8FAF9D] mb-1.5">Endpoint Permissions</label>
                <div className="grid grid-cols-2 gap-2">
                  {ALL_PERMS.map((p) => (
                    <label key={p} className="flex items-center gap-2 p-2 rounded bg-[#020604]/70 border border-[#123D29] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.permissions.includes(p)}
                        onChange={() => togglePermission(p)}
                      />
                      <span className="font-mono">{p}</span>
                    </label>
                  ))}
                </div>
              </div>
              <button
                type="submit"
                className="sentinel-btn-primary w-full py-2.5 rounded-lg text-sm"
              >
                Generate Secret Key
              </button>
            </form>
          </div>
        </div>
      )}

      {/* One-Time Key Reveal Modal */}
      {revealedKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020604]/85 backdrop-blur-md p-4">
          <div className="sentinel-panel w-full max-w-lg rounded-xl p-6 border border-[#00FF88]/50 shadow-emerald space-y-4">
            <h3 className="font-display font-bold text-lg text-[#F0FFF5]">Copy Your API Secret Now</h3>
            <p className="text-xs text-[#FFB020]">
              SENTINEL hashes API keys with SHA-256 and will never display the full key again after closing this dialog.
            </p>
            <div className="flex items-center gap-2 p-3 rounded-lg bg-[#020604] border border-[#123D29] font-mono text-xs text-[#00FF88] break-all">
              <span className="flex-1">{revealedKey.raw_key}</span>
              <button
                type="button"
                onClick={copySecret}
                className="px-3 py-1.5 rounded bg-[#003D25] hover:bg-[#006B40] text-[#F0FFF5] shrink-0 inline-flex items-center gap-1"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#00FF88]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setRevealedKey(null)}
                className="sentinel-btn-primary px-4 py-2 rounded-lg text-xs"
              >
                I Have Stored This Key
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Usage Drawer/Modal */}
      {usageData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020604]/80 p-4">
          <div className="sentinel-panel w-full max-w-xl rounded-xl p-6 space-y-4 border border-[#123D29]">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-[#F0FFF5]">Key Usage — {usageData.key?.name}</h3>
              <button type="button" onClick={() => setUsageData(null)} className="text-[#8FAF9D] hover:text-[#00FF88]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs font-mono text-[#8FAF9D]">
              Total Logged Requests: <span className="text-[#00FF88] font-bold">{usageData.total_logged_requests}</span>
            </div>
            <div className="max-h-64 overflow-y-auto space-y-2 text-xs font-mono">
              {(usageData.recent_logs || []).map((l) => (
                <div key={l.id} className="flex justify-between p-2 rounded bg-[#020604]/60 border border-[#123D29]">
                  <span>{l.method} {l.endpoint}</span>
                  <span className={l.status_code >= 400 ? 'text-[#FF1744]' : 'text-[#00FF88]'}>
                    {l.status_code} ({l.response_time}ms)
                  </span>
                </div>
              ))}
              {(usageData.recent_logs || []).length === 0 && <p className="text-[#8FAF9D]">No requests recorded with this key yet.</p>}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        message={confirmAction?.message}
        confirmLabel={confirmAction?.confirmLabel}
        danger={confirmAction?.danger}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          const fn = confirmAction?.run;
          setConfirmAction(null);
          if (fn) fn();
        }}
      />
    </div>
  );
}
