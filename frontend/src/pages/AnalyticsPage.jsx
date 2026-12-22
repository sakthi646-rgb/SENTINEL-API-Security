import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, FileDown, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

const TOOLTIP_STYLE = {
  backgroundColor: '#050D09',
  borderColor: '#123D29',
  color: '#F0FFF5',
  fontSize: '12px',
  borderRadius: '8px',
};

export default function AnalyticsPage() {
  const { addToast } = useToast();
  const [period, setPeriod] = useState('monthly');
  const [dates, setDates] = useState({ start: '', end: '' });
  const [data, setData] = useState(null);

  const loadAnalytics = useCallback(async () => {
    try {
      const params = { period };
      if (dates.start && dates.end) {
        params.start_date = new Date(dates.start).toISOString();
        params.end_date = new Date(dates.end).toISOString();
      }
      const res = await api.get('/analytics', { params });
      setData(res.data);
    } catch {
      addToast('Failed to load analytics reports.', 'error');
    }
  }, [period, dates.start, dates.end, addToast]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const downloadFile = async (kind) => {
    try {
      const params = { period };
      if (dates.start && dates.end) {
        params.start_date = new Date(dates.start).toISOString();
        params.end_date = new Date(dates.end).toISOString();
      }
      const res = await api.get(`/analytics/export/${kind}`, { params, responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = kind === 'pdf' ? 'sentinel_security_report.pdf' : 'sentinel_analytics_report.csv';
      a.click();
      URL.revokeObjectURL(url);
      addToast(`Downloaded ${kind.toUpperCase()} report.`, 'success');
    } catch {
      addToast(`Failed to generate ${kind.toUpperCase()} report.`, 'error');
    }
  };

  const s = data?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#F0FFF5] flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-[#00FF88]" /> Security Analytics &amp; Executive Reports
          </h1>
          <p className="text-sm text-[#8FAF9D]">Daily, weekly, and monthly traffic trends, status distribution &amp; PDF/CSV exports</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['daily', 'weekly', 'monthly'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border ${
                period === p ? 'bg-[#003D25]/80 border-[#00FF88] text-[#00FF88]' : 'bg-[#050D09] border-[#123D29] text-[#8FAF9D]'
              }`}
            >
              {p}
            </button>
          ))}
          <input type="date" value={dates.start} onChange={(e) => setDates((d) => ({ ...d, start: e.target.value }))} className="px-2 py-1 rounded bg-[#050D09] border border-[#123D29] text-xs text-[#F0FFF5]" />
          <input type="date" value={dates.end} onChange={(e) => setDates((d) => ({ ...d, end: e.target.value }))} className="px-2 py-1 rounded bg-[#050D09] border border-[#123D29] text-xs text-[#F0FFF5]" />

          <button type="button" onClick={() => downloadFile('csv')} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#003D25] hover:bg-[#006B40] border border-[#123D29] text-xs text-[#F0FFF5]">
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button type="button" onClick={() => downloadFile('pdf')} className="sentinel-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs">
            <FileDown className="w-3.5 h-3.5" /> PDF Report
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#123D29] text-xs text-[#8FAF9D] hover:text-[#F0FFF5]">
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
        </div>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          ['Total Requests', s.total_requests ?? 0],
          ['Blocked Requests', s.blocked_requests ?? 0],
          ['Detected Threats', s.detected_threats ?? 0],
          ['Avg Response Time', `${s.average_response_time_ms ?? 0} ms`],
          ['Block Rate', `${s.block_rate_percent ?? 0}%`],
        ].map(([label, val]) => (
          <div key={label} className="sentinel-panel sentinel-stat-card rounded-xl p-4">
            <div className="text-xs text-[#8FAF9D]">{label}</div>
            <div className="mt-1.5 text-xl font-display font-bold text-[#F0FFF5]">{val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="sentinel-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-4">Usage &amp; Security Incident Trend</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.usage_timeline || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(18, 61, 41, 0.5)" />
                <XAxis dataKey="date" stroke="#8FAF9D" fontSize={11} />
                <YAxis stroke="#8FAF9D" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Line type="monotone" dataKey="total" name="Requests" stroke="#64FFDA" strokeWidth={2} />
                <Line type="monotone" dataKey="blocked" name="Blocked" stroke="#FF1744" strokeWidth={2} />
                <Line type="monotone" dataKey="threats" name="Threats" stroke="#FFB020" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sentinel-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-4">Peak Traffic Periods (UTC Hours)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.peak_hours || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(18, 61, 41, 0.5)" />
                <XAxis dataKey="hour" stroke="#8FAF9D" fontSize={10} interval={2} />
                <YAxis stroke="#8FAF9D" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="requests" fill="#00FF88" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Endpoint & Key Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="sentinel-panel rounded-xl p-5 overflow-x-auto">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-3">Endpoint Performance</h2>
          <table className="w-full text-left text-xs font-mono">
            <thead className="text-[#8FAF9D] border-b border-[#123D29]">
              <tr>
                <th className="py-2 pr-3">Endpoint</th>
                <th className="py-2 pr-3">Reqs</th>
                <th className="py-2 pr-3">Blocked</th>
                <th className="py-2">Avg ms</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123D29]/50">
              {(data?.endpoint_performance || []).slice(0, 10).map((e) => (
                <tr key={e.endpoint}>
                  <td className="py-2 pr-3 text-[#F0FFF5] truncate max-w-[200px]">{e.endpoint}</td>
                  <td className="py-2 pr-3 text-[#64FFDA]">{e.requests}</td>
                  <td className="py-2 pr-3 text-[#FF1744]">{e.blocked}</td>
                  <td className="py-2 text-[#8FAF9D]">{e.avg_response_time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="sentinel-panel rounded-xl p-5 overflow-x-auto">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-3">API Key Performance &amp; HTTP Status Breakdown</h2>
          <table className="w-full text-left text-xs font-mono mb-4">
            <thead className="text-[#8FAF9D] border-b border-[#123D29]">
              <tr>
                <th className="py-2 pr-3">Key</th>
                <th className="py-2 pr-3">Reqs</th>
                <th className="py-2 pr-3">Blocked</th>
                <th className="py-2">Avg ms</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123D29]/50">
              {(data?.api_key_performance || []).map((k) => (
                <tr key={k.api_key_id}>
                  <td className="py-2 pr-3 text-[#F0FFF5]">{k.name}</td>
                  <td className="py-2 pr-3 text-[#00FF88]">{k.requests}</td>
                  <td className="py-2 pr-3 text-[#FF1744]">{k.blocked}</td>
                  <td className="py-2 text-[#8FAF9D]">{k.avg_response_time}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-2">
            {(data?.status_distribution || []).map((sd) => (
              <span key={sd.status} className="px-2.5 py-1 rounded bg-[#020604]/60 border border-[#123D29] text-xs font-mono">
                HTTP {sd.status}: <strong className={Number(sd.status) >= 400 ? 'text-[#FF1744]' : 'text-[#00FF88]'}>{sd.count}</strong>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
