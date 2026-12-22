import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, Search, ShieldAlert, X } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const SEVERITY_BADGE = {
  Low: 'bg-[#64FFDA]/15 text-[#64FFDA] border-[#64FFDA]/30',
  Medium: 'bg-[#FFB020]/15 text-[#FFB020] border-[#FFB020]/30',
  High: 'bg-[#FF7800]/20 text-[#FF7800] border-[#FF7800]/40',
  Critical: 'bg-[#FF1744]/20 text-[#FF1744] border-[#FF1744]/40',
};

export default function SecurityAlertsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const canMutate = user?.role !== 'VIEWER';

  const [alerts, setAlerts] = useState([]);
  const [unresolvedCount, setUnresolvedCount] = useState(0);
  const [severity, setSeverity] = useState('');
  const [resolved, setResolved] = useState('');
  const [search, setSearch] = useState('');
  const [detailAlert, setDetailAlert] = useState(null);

  const loadAlerts = useCallback(async () => {
    try {
      const params = { page_size: 40 };
      if (severity) params.severity = severity;
      if (resolved !== '') params.resolved = resolved === 'true';
      if (search.trim()) params.search = search.trim();
      const res = await api.get('/alerts', { params });
      setAlerts(res.data.items || []);
      setUnresolvedCount(res.data.unresolved_count || 0);
    } catch {
      addToast('Failed to load security alerts.', 'error');
    }
  }, [severity, resolved, search, addToast]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleResolve = async (a) => {
    try {
      await api.patch(`/alerts/${a.id}/resolve`);
      addToast('Security alert marked as resolved.', 'success');
      loadAlerts();
    } catch {
      addToast('Could not resolve alert.', 'error');
    }
  };

  const handleReopen = async (a) => {
    try {
      await api.patch(`/alerts/${a.id}/reopen`);
      addToast('Security alert reopened.', 'warning');
      loadAlerts();
    } catch {
      addToast('Could not reopen alert.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-[#F0FFF5] flex items-center gap-2.5">
          <ShieldAlert className="w-6 h-6 text-[#FF1744]" /> Security Alerts Center
        </h1>
        <p className="text-sm text-[#8FAF9D]">
          Active unresolved incidents: <span className="font-mono text-[#FF1744] font-bold">{unresolvedCount}</span> (duplicate alert suppression active)
        </p>
      </div>

      <div className="sentinel-panel rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8FAF9D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search alert message or IP..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]"
          />
        </div>
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]">
          <option value="">All Severities</option>
          {['Low', 'Medium', 'High', 'Critical'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={resolved} onChange={(e) => setResolved(e.target.value)} className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]">
          <option value="">All States</option>
          <option value="false">Unresolved Only</option>
          <option value="true">Resolved Only</option>
        </select>
      </div>

      <div className="space-y-3">
        {alerts.map((a) => (
          <div key={a.id} className="sentinel-panel rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 cursor-pointer" onClick={() => setDetailAlert(a)}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2 py-0.5 rounded border text-[11px] font-mono ${SEVERITY_BADGE[a.severity] || SEVERITY_BADGE.Medium}`}>
                  {a.severity}
                </span>
                <span className="font-semibold text-sm text-[#F0FFF5]">{a.alert_type}</span>
                {a.ip_address && <span className="font-mono text-xs text-[#8FAF9D]">IP: {a.ip_address}</span>}
              </div>
              <p className="text-xs text-[#8FAF9D]">{a.message}</p>
              <div className="text-[11px] font-mono text-[#8FAF9D]/70">
                Triggered: {new Date(a.created_at).toLocaleString()}
                {a.resolved_at && ` · Resolved: ${new Date(a.resolved_at).toLocaleString()}`}
              </div>
            </div>

            {canMutate && (
              <div className="flex items-center gap-2 shrink-0">
                {!a.is_resolved ? (
                  <button
                    type="button"
                    onClick={() => handleResolve(a)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00FF88]/15 border border-[#00FF88]/35 text-[#00FF88] text-xs hover:bg-[#00FF88]/25"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleReopen(a)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#003D25]/40 border border-[#123D29] text-[#8FAF9D] text-xs hover:text-[#F0FFF5]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reopen
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        {alerts.length === 0 && (
          <div className="sentinel-panel rounded-xl p-10 text-center text-sm text-[#8FAF9D]">
            No security alerts match the selected filter.
          </div>
        )}
      </div>

      {detailAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020604]/80 p-4">
          <div className="sentinel-panel w-full max-w-lg rounded-xl p-6 space-y-3 border border-[#123D29]">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-[#F0FFF5]">{detailAlert.alert_type}</h3>
              <button type="button" onClick={() => setDetailAlert(null)} className="text-[#8FAF9D] hover:text-[#00FF88]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <pre className="p-3 rounded bg-[#020604] border border-[#123D29] text-xs font-mono text-[#64FFDA] overflow-x-auto">
              {JSON.stringify(detailAlert, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
