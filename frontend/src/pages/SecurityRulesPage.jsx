import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Power, ShieldCheck, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';

export default function SecurityRulesPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [rules, setRules] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({
    rule_name: '',
    rule_type: 'CustomRegex',
    pattern: '',
    action: 'Block',
    severity: 'High',
  });

  const loadRules = useCallback(async () => {
    try {
      const res = await api.get('/security-rules');
      setRules(res.data || []);
    } catch {
      addToast('Failed to load WAF rules.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/security-rules', form);
      setForm({ rule_name: '', rule_type: 'CustomRegex', pattern: '', action: 'Block', severity: 'High' });
      addToast('Security rule activated.', 'success');
      loadRules();
    } catch (err) {
      addToast(err.response?.data?.detail || 'Invalid pattern or duplicate rule name.', 'error');
    }
  };

  const toggleRule = async (rule) => {
    try {
      await api.patch(`/security-rules/${rule.id}`, { is_active: !rule.is_active });
      loadRules();
    } catch {
      addToast('Unable to toggle security rule.', 'error');
    }
  };

  const deleteRule = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/security-rules/${deleteTarget.id}`);
      addToast('Security rule deleted.', 'warning');
      setDeleteTarget(null);
      loadRules();
    } catch {
      addToast('Could not delete rule.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-[#F0FFF5] flex items-center gap-2.5">
          <ShieldCheck className="w-6 h-6 text-[#00FF88]" /> Security Firewall Rules
        </h1>
        <p className="text-sm text-[#8FAF9D]">
          Bounded regex inspection signatures supporting Block, Log, and Alert mitigation modes
        </p>
      </div>

      {isAdmin && (
        <form onSubmit={handleCreate} className="sentinel-panel rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <input
            type="text"
            required
            value={form.rule_name}
            onChange={(e) => setForm({ ...form, rule_name: e.target.value })}
            placeholder="Rule name"
            className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]"
          />
          <select value={form.rule_type} onChange={(e) => setForm({ ...form, rule_type: e.target.value })} className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]">
            {['SQLi', 'XSS', 'PathTraversal', 'CommandInjection', 'HeaderInjection', 'CustomRegex'].map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <input
            type="text"
            required
            value={form.pattern}
            onChange={(e) => setForm({ ...form, pattern: e.target.value })}
            placeholder="Regex pattern (bounded)"
            className="lg:col-span-2 px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5] font-mono"
          />
          <select value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })} className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]">
            {['Block', 'Alert', 'Log'].map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
          <button type="submit" className="sentinel-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg">
            <Plus className="w-4 h-4" /> Add Rule
          </button>
        </form>
      )}

      <div className="sentinel-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#020604]/70 text-[#8FAF9D] border-b border-[#123D29]">
              <tr>
                <th className="py-3 px-4">Rule Name</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Signature Pattern</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">State</th>
                {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123D29]/50">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-[#003D25]/20">
                  <td className="py-3 px-4 font-semibold text-[#F0FFF5]">{r.rule_name}</td>
                  <td className="py-3 px-4 font-mono text-[#64FFDA]">{r.rule_type}</td>
                  <td className="py-3 px-4 font-mono text-[#8FAF9D] max-w-xs truncate">{r.pattern}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                      r.action === 'Block' ? 'bg-[#FF1744]/20 text-[#FF1744]' : 'bg-[#FFB020]/20 text-[#FFB020]'
                    }`}>{r.action}</span>
                  </td>
                  <td className="py-3 px-4 font-mono">{r.severity}</td>
                  <td className="py-3 px-4">{r.is_active ? 'Active' : 'Disabled'}</td>
                  {isAdmin && (
                    <td className="py-3 px-4 text-right space-x-2">
                      <button type="button" onClick={() => toggleRule(r)} className="p-1.5 rounded border border-[#123D29] text-[#8FAF9D] hover:text-[#FFB020]">
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(r)} className="p-1.5 rounded border border-[#FF1744]/35 text-[#FF1744]">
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
        title="Delete Security Rule?"
        message={`Remove signature rule "${deleteTarget?.rule_name}"?`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={deleteRule}
      />
    </div>
  );
}
