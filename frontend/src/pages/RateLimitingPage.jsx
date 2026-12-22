import React, { useCallback, useEffect, useState } from 'react';
import { Gauge, Plus, Power, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';

export default function RateLimitingPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [rules, setRules] = useState([]);
  const [buckets, setBuckets] = useState([]);
  const [form, setForm] = useState({ endpoint: '/api/v1/demo/data', method: 'GET', limit: 60, time_window: 60 });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [rRes, bRes] = await Promise.all([api.get('/rate-limits'), api.get('/rate-limits/usage')]);
      setRules(rRes.data || []);
      setBuckets(bRes.data?.buckets || []);
    } catch {
      addToast('Failed to load rate limit configuration.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
    const id = setInterval(loadData, 10000);
    return () => clearInterval(id);
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/rate-limits', form);
      addToast('Rate limit rule saved.', 'success');
      loadData();
    } catch (err) {
      addToast(err.response?.data?.detail || 'Failed to create rule.', 'error');
    }
  };

  const toggleRule = async (r) => {
    try {
      await api.patch(`/rate-limits/${r.id}`, { is_active: !r.is_active });
      loadData();
    } catch {
      addToast('Unable to toggle rule.', 'error');
    }
  };

  const deleteRule = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/rate-limits/${deleteTarget.id}`);
      addToast('Rule removed.', 'warning');
      setDeleteTarget(null);
      loadData();
    } catch {
      addToast('Failed to delete rule.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-[#F0FFF5]">Rate Limiting &amp; Atomic Quota Control</h1>
        <p className="text-sm text-[#8FAF9D]">Persistent MySQL rate counters, per-endpoint thresholds &amp; live bucket utilization</p>
      </div>

      {/* Live Rate Limit Usage Progress Bars */}
      <div className="sentinel-panel rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F0FFF5]">
          <Gauge className="w-4 h-4 text-[#00FF88]" /> Active Rate Window Consumption
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {buckets.map((b) => {
            const barColor =
              b.usage_percent >= 90 ? 'bg-[#FF1744]' : b.usage_percent >= 65 ? 'bg-[#FFB020]' : 'bg-[#00FF88]';
            return (
              <div key={b.id} className="p-3.5 rounded-lg bg-[#020604]/60 border border-[#123D29] space-y-2 text-xs">
                <div className="flex items-center justify-between font-mono">
                  <span className="text-[#F0FFF5] truncate max-w-[240px]">
                    {b.method} {b.endpoint}
                  </span>
                  <span className="text-[#64FFDA]">
                    {b.request_count} / {b.limit} ({b.usage_percent}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#003D25]/60 overflow-hidden">
                  <div className={`h-full transition-all duration-300 ${barColor}`} style={{ width: `${b.usage_percent}%` }} />
                </div>
                <div className="flex justify-between text-[11px] font-mono text-[#8FAF9D]">
                  <span>Scope: {b.identifier}</span>
                  <span>Resets: {new Date(b.window_end).toLocaleTimeString()}</span>
                </div>
              </div>
            );
          })}
          {buckets.length === 0 && (
            <p className="text-xs text-[#8FAF9D]">No active traffic buckets inside the current window.</p>
          )}
        </div>
      </div>

      {isAdmin && (
        <form onSubmit={handleCreate} className="sentinel-panel rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#F0FFF5]">Create Custom Rate Limit Rule</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <input
              type="text"
              required
              value={form.endpoint}
              onChange={(e) => setForm({ ...form, endpoint: e.target.value })}
              placeholder="/api/v1/demo/*"
              className="lg:col-span-2 px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5] font-mono"
            />
            <select
              value={form.method}
              onChange={(e) => setForm({ ...form, method: e.target.value })}
              className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]"
            >
              {['ALL', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={form.limit}
              onChange={(e) => setForm({ ...form, limit: Number(e.target.value) })}
              placeholder="Max requests"
              className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                value={form.time_window}
                onChange={(e) => setForm({ ...form, time_window: Number(e.target.value) })}
                placeholder="Window (s)"
                className="w-24 px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]"
              />
              <button type="submit" className="sentinel-btn-primary flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg">
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Rules Table */}
      <div className="sentinel-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#020604]/70 text-[#8FAF9D] border-b border-[#123D29]">
              <tr>
                <th className="py-3 px-4">Endpoint Pattern</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Limit</th>
                <th className="py-3 px-4">Window (sec)</th>
                <th className="py-3 px-4">Status</th>
                {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123D29]/50 font-mono">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-[#003D25]/20">
                  <td className="py-3 px-4 text-[#F0FFF5]">{r.endpoint}</td>
                  <td className="py-3 px-4 text-[#64FFDA]">{r.method}</td>
                  <td className="py-3 px-4 text-[#FFB020]">{r.limit} req</td>
                  <td className="py-3 px-4 text-[#8FAF9D]">{r.time_window}s</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] ${r.is_active ? 'bg-[#00FF88]/15 text-[#00FF88]' : 'bg-[#003D25]/40 text-[#8FAF9D]'}`}>
                      {r.is_active ? 'Enforced' : 'Paused'}
                    </span>
                  </td>
                  {isAdmin && (
                    <td className="py-3 px-4 text-right space-x-2">
                      <button type="button" onClick={() => toggleRule(r)} className="p-1.5 rounded border border-[#123D29] text-[#8FAF9D] hover:text-[#FFB020]">
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(r)} className="p-1.5 rounded border border-[#FF1744]/35 text-[#FF1744] hover:bg-[#FF1744]/15">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Rate Limit Rule?"
        message={`Remove custom limit on ${deleteTarget?.method} ${deleteTarget?.endpoint}?`}
        confirmLabel="Delete Rule"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={deleteRule}
      />
    </div>
  );
}
