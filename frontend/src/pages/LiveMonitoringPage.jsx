import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pause, Play, Radio, Search, X } from 'lucide-react';
import api, { WS_BASE_URL, getStoredAccessToken } from '../services/api';
import { useToast } from '../context/ToastContext';

const METHOD_COLORS = {
  GET: 'bg-[#00FF88]/15 text-[#00FF88] border-[#00FF88]/30',
  POST: 'bg-[#64FFDA]/15 text-[#64FFDA] border-[#64FFDA]/30',
  PUT: 'bg-[#FFB020]/15 text-[#FFB020] border-[#FFB020]/30',
  DELETE: 'bg-[#FF1744]/15 text-[#FF1744] border-[#FF1744]/30',
  PATCH: 'bg-[#39FF14]/15 text-[#39FF14] border-[#39FF14]/30',
};

export default function LiveMonitoringPage() {
  const { addToast } = useToast();
  const [events, setEvents] = useState([]);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  const [connected, setConnected] = useState(false);
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [threatFilter, setThreatFilter] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);

  useEffect(() => {
    let ws;
    let reconnectTimer;
    let cancelled = false;

    const connect = () => {
      const tok = getStoredAccessToken();
      if (!tok || cancelled) return;
      ws = new WebSocket(`${WS_BASE_URL}/ws/monitoring?token=${encodeURIComponent(tok)}`);

      ws.onopen = () => {
        if (!cancelled) setConnected(true);
      };
      ws.onmessage = (e) => {
        if (pausedRef.current) return;
        try {
          const msg = JSON.parse(e.data);
          if (msg.type === 'event' && msg.data) {
            setEvents((prev) => [msg.data, ...prev].slice(0, 150));
          }
        } catch {
          // ignore
        }
      };
      ws.onclose = () => {
        if (!cancelled) {
          setConnected(false);
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    };

    connect();
    const pingId = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) ws.send('ping');
    }, 20000);

    return () => {
      cancelled = true;
      clearTimeout(reconnectTimer);
      clearInterval(pingId);
      if (ws) ws.close();
    };
  }, []);

  const filtered = useMemo(() => {
    return events.filter((ev) => {
      if (methodFilter && ev.method !== methodFilter) return false;
      if (statusFilter === '2xx' && (ev.status_code < 200 || ev.status_code >= 300)) return false;
      if (statusFilter === '4xx' && (ev.status_code < 400 || ev.status_code >= 500)) return false;
      if (statusFilter === 'threats' && !ev.is_threat) return false;
      if (threatFilter && ev.threat_type !== threatFilter) return false;
      if (search.trim()) {
        const s = search.trim().toLowerCase();
        const hay = `${ev.endpoint} ${ev.ip_address} ${ev.threat_type || ''} ${ev.api_key_prefix || ''}`.toLowerCase();
        if (!hay.includes(s)) return false;
      }
      return true;
    });
  }, [events, methodFilter, statusFilter, threatFilter, search]);

  const handleExportCsv = async () => {
    try {
      const res = await api.get('/logs/export', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sentinel_live_monitoring.csv';
      a.click();
      URL.revokeObjectURL(url);
      addToast('Exported authorized logs to CSV.', 'success');
    } catch {
      addToast('CSV export failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#F0FFF5] flex items-center gap-2.5">
            <Radio className={`w-5 h-5 ${connected ? 'text-[#00FF88] animate-pulse' : 'text-[#FFB020]'}`} />
            Real-Time WebSocket Stream
          </h1>
          <p className="text-sm text-[#8FAF9D]">
            Status: {connected ? 'Connected & Streaming (Auto-Reconnect Armed)' : 'Reconnecting WebSocket...'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#123D29] bg-[#091710] text-xs font-medium text-[#F0FFF5] hover:border-[#00FF88]"
          >
            {paused ? <Play className="w-4 h-4 text-[#00FF88]" /> : <Pause className="w-4 h-4 text-[#FFB020]" />}
            {paused ? 'Resume Stream' : 'Pause Stream'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="sentinel-btn-primary inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="sentinel-panel rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8FAF9D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter endpoint, IP, key..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]"
          />
        </div>
        <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]">
          <option value="">All HTTP Methods</option>
          {['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]">
          <option value="">All Status Codes</option>
          <option value="2xx">2xx Success</option>
          <option value="4xx">4xx Blocked / Errors</option>
          <option value="threats">Threats Only</option>
        </select>
        <select value={threatFilter} onChange={(e) => setThreatFilter(e.target.value)} className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]">
          <option value="">All Threat Types</option>
          {['SQLi', 'XSS', 'PathTraversal', 'CommandInjection', 'RateLimit', 'BlacklistedIP'].map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>

      {/* Live Feed Table */}
      <div className="sentinel-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-[#020604]/70 text-[#8FAF9D] border-b border-[#123D29]">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Endpoint</th>
                <th className="py-3 px-4">Client IP</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Latency</th>
                <th className="py-3 px-4">API Key</th>
                <th className="py-3 px-4">Threat / Limit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123D29]/50">
              {filtered.map((ev, idx) => (
                <tr
                  key={`${ev.id || 'ws'}-${idx}`}
                  onClick={() => setSelectedEvent(ev)}
                  className="hover:bg-[#003D25]/25 cursor-pointer"
                >
                  <td className="py-2.5 px-4 text-[#8FAF9D]">{new Date(ev.created_at).toLocaleTimeString()}</td>
                  <td className="py-2.5 px-4">
                    <span className={`px-2 py-0.5 rounded border text-[10px] ${METHOD_COLORS[ev.method] || 'bg-white/5 text-white'}`}>
                      {ev.method}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-[#F0FFF5] max-w-[220px] truncate">{ev.endpoint}</td>
                  <td className="py-2.5 px-4 text-[#8FAF9D]">{ev.ip_address}</td>
                  <td className={`py-2.5 px-4 font-bold ${ev.status_code >= 400 ? 'text-[#FF1744]' : 'text-[#00FF88]'}`}>
                    {ev.status_code}
                  </td>
                  <td className="py-2.5 px-4 text-[#8FAF9D]">{ev.response_time} ms</td>
                  <td className="py-2.5 px-4 text-[#64FFDA]">{ev.api_key_prefix || '—'}</td>
                  <td className="py-2.5 px-4">
                    {ev.is_threat ? (
                      <span className="px-2 py-0.5 rounded bg-[#FF1744]/20 text-[#FF1744]">{ev.threat_type || 'Threat'}</span>
                    ) : (
                      <span className="text-[#8FAF9D]">{ev.rate_limit_status || 'OK'}</span>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#8FAF9D] font-sans">
                    Waiting for incoming gateway traffic events...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020604]/80 p-4">
          <div className="sentinel-panel w-full max-w-lg rounded-xl p-6 space-y-3 border border-[#123D29]">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-[#F0FFF5]">Sanitized Event Payload</h3>
              <button type="button" onClick={() => setSelectedEvent(null)} className="text-[#8FAF9D] hover:text-[#00FF88]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-[#020604] border border-[#123D29] text-xs font-mono text-[#64FFDA] overflow-x-auto max-h-80">
              {JSON.stringify(selectedEvent, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
