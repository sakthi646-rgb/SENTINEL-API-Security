import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileText, Search, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

export default function RequestLogsPage() {
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();

  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [method, setMethod] = useState('');
  const [statusCode, setStatusCode] = useState('');
  const [selected, setSelected] = useState(null);

  const loadLogs = useCallback(async () => {
    try {
      const params = { page, page_size: 20 };
      if (search.trim()) params.search = search.trim();
      if (method) params.method = method;
      if (statusCode) params.status_code = Number(statusCode);
      const res = await api.get('/logs', { params });
      setLogs(res.data.items || []);
      setTotal(res.data.total || 0);
    } catch {
      addToast('Failed to fetch request logs.', 'error');
    }
  }, [page, search, method, statusCode, addToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const exportCsv = async () => {
    try {
      const res = await api.get('/logs/export', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sentinel_request_logs.csv';
      a.click();
      URL.revokeObjectURL(url);
      addToast('Request logs CSV exported.', 'success');
    } catch {
      addToast('Export failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#F0FFF5] flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-[#64FFDA]" /> Sanitized Request Logs
          </h1>
          <p className="text-sm text-[#8FAF9D]">Audit-safe HTTP telemetry (credentials, tokens &amp; cookies redacted)</p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="sentinel-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      <div className="sentinel-panel rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8FAF9D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search endpoint, IP or threat type..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]"
          />
        </div>
        <select value={method} onChange={(e) => { setPage(1); setMethod(e.target.value); }} className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]">
          <option value="">All Methods</option>
          {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <select value={statusCode} onChange={(e) => { setPage(1); setStatusCode(e.target.value); }} className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]">
          <option value="">All Status Codes</option>
          {[200, 201, 400, 401, 403, 429, 500].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="sentinel-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-[#020604]/70 text-[#8FAF9D] border-b border-[#123D29]">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Endpoint</th>
                <th className="py-3 px-4">IP</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Latency</th>
                <th className="py-3 px-4">Threat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123D29]/50">
              {logs.map((l) => (
                <tr key={l.id} onClick={() => setSelected(l)} className="hover:bg-[#003D25]/25 cursor-pointer">
                  <td className="py-2.5 px-4 text-[#8FAF9D]">{new Date(l.created_at).toLocaleString()}</td>
                  <td className="py-2.5 px-4 text-[#64FFDA]">{l.method}</td>
                  <td className="py-2.5 px-4 text-[#F0FFF5] max-w-[220px] truncate">{l.endpoint}</td>
                  <td className="py-2.5 px-4 text-[#8FAF9D]">{l.ip_address}</td>
                  <td className={`py-2.5 px-4 font-bold ${l.status_code >= 400 ? 'text-[#FF1744]' : 'text-[#00FF88]'}`}>{l.status_code}</td>
                  <td className="py-2.5 px-4 text-[#8FAF9D]">{l.response_time} ms</td>
                  <td className="py-2.5 px-4">
                    {l.is_threat ? (
                      <span className="px-2 py-0.5 rounded bg-[#FF1744]/20 text-[#FF1744]">{l.threat_type || 'Blocked'}</span>
                    ) : (
                      <span className="text-[#00FF88]/75">Clean</span>
                    )}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center text-[#8FAF9D] font-sans">No logs recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-[#123D29] flex items-center justify-between text-xs text-[#8FAF9D]">
          <span>Total records: {total}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-2.5 py-1 rounded border border-[#123D29] disabled:opacity-40">Prev</button>
            <span className="px-2 py-1 font-mono">Page {page}</span>
            <button type="button" disabled={page * 20 >= total} onClick={() => setPage((p) => p + 1)} className="px-2.5 py-1 rounded border border-[#123D29] disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020604]/80 p-4">
          <div className="sentinel-panel w-full max-w-lg rounded-xl p-6 space-y-3 border border-[#123D29]">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-[#F0FFF5]">Request Log #{selected.id}</h3>
              <button type="button" onClick={() => setSelected(null)} className="text-[#8FAF9D] hover:text-[#00FF88]"><X className="w-5 h-5" /></button>
            </div>
            <pre className="p-3 rounded bg-[#020604] border border-[#123D29] text-xs font-mono text-[#64FFDA] overflow-x-auto max-h-80">
              {JSON.stringify(selected, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
