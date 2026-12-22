import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Clock,
  Cpu,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api from '../services/api';
import LoadingSkeleton from '../components/LoadingSkeleton';
import { useToast } from '../context/ToastContext';

const TIME_RANGES = [
  { key: '5m', label: 'Last 5m' },
  { key: '1h', label: 'Last 1h' },
  { key: '24h', label: 'Last 24h' },
  { key: '7d', label: 'Last 7d' },
  { key: '30d', label: 'Last 30d' },
  { key: 'custom', label: 'Custom Range' },
];

// Green holographic palette + crimson reserved strictly for critical threat slices
const PIE_COLORS = ['#00FF88', '#64FFDA', '#39FF14', '#FFB020', '#FF7800', '#FF1744'];

const TOOLTIP_STYLE = {
  backgroundColor: '#050D09',
  borderColor: '#123D29',
  color: '#F0FFF5',
  fontSize: '12px',
  borderRadius: '8px',
};

export default function DashboardPage() {
  const { addToast } = useToast();
  const [range, setRange] = useState('24h');
  const [customDates, setCustomDates] = useState({ start: '', end: '' });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = useCallback(async () => {
    try {
      const params = { range };
      if (range === 'custom' && customDates.start && customDates.end) {
        params.start_date = new Date(customDates.start).toISOString();
        params.end_date = new Date(customDates.end).toISOString();
      }
      const res = await api.get('/dashboard/stats', { params });
      setData(res.data);
    } catch {
      addToast('Failed to load real-time dashboard metrics.', 'error');
    } finally {
      setLoading(false);
    }
  }, [range, customDates.start, customDates.end, addToast]);

  useEffect(() => {
    setLoading(true);
    fetchStats();
    const id = setInterval(fetchStats, 20000);
    return () => clearInterval(id);
  }, [fetchStats]);

  if (loading && !data) {
    return <LoadingSkeleton cards={8} />;
  }

  const cards = data?.cards || {};
  const health = data?.server_health || {};

  const statCards = [
    { label: 'Total API Requests', value: cards.total_requests ?? 0, icon: Activity, color: 'text-[#64FFDA]' },
    { label: 'Active API Keys', value: cards.active_api_keys ?? 0, icon: KeyRound, color: 'text-[#39FF14]' },
    { label: 'Successful Requests', value: cards.successful_requests ?? 0, icon: ShieldCheck, color: 'text-[#00FF88]' },
    { label: 'Failed Requests', value: cards.failed_requests ?? 0, icon: AlertTriangle, color: 'text-[#FFB020]' },
    { label: 'Blocked Requests', value: cards.blocked_requests ?? 0, icon: ShieldOff, color: 'text-[#FF1744]' },
    { label: 'Detected Threats', value: cards.detected_threats ?? 0, icon: ShieldAlert, color: 'text-[#FF7800]' },
    { label: 'Avg Response Time', value: `${cards.avg_response_time ?? 0} ms`, icon: Clock, color: 'text-[#64FFDA]' },
    { label: 'Active Security Rules', value: cards.active_security_rules ?? 0, icon: TrendingUp, color: 'text-[#00FF88]' },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Time Filter Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#F0FFF5] tracking-tight">
            Security Operations Overview
          </h1>
          <p className="text-sm text-[#8FAF9D]">
            Live API gateway telemetry, rate limit enforcement &amp; threat analytics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {TIME_RANGES.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setRange(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                range === t.key
                  ? 'bg-[#003D25]/80 border-[#00FF88] text-[#00FF88] shadow-[0_0_12px_rgba(0,255,136,0.18)]'
                  : 'bg-[#050D09] border-[#123D29] text-[#8FAF9D] hover:text-[#F0FFF5] hover:border-[#00FF88]/40'
              }`}
            >
              {t.label}
            </button>
          ))}
          {range === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customDates.start}
                onChange={(e) => setCustomDates((s) => ({ ...s, start: e.target.value }))}
                className="px-2 py-1 rounded bg-[#050D09] border border-[#123D29] text-xs text-[#F0FFF5]"
              />
              <input
                type="date"
                value={customDates.end}
                onChange={(e) => setCustomDates((s) => ({ ...s, end: e.target.value }))}
                className="px-2 py-1 rounded bg-[#050D09] border border-[#123D29] text-xs text-[#F0FFF5]"
              />
            </div>
          )}
          <button
            type="button"
            onClick={fetchStats}
            aria-label="Refresh telemetry"
            className="p-2 rounded-lg bg-[#050D09] border border-[#123D29] text-[#8FAF9D] hover:text-[#00FF88] hover:border-[#00FF88]"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 8 Green Gradient KPI Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="sentinel-panel sentinel-stat-card rounded-xl p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-[#8FAF9D]">{c.label}</p>
                <p className="mt-2 text-2xl font-display font-bold text-[#F0FFF5]">{c.value}</p>
              </div>
              <div className={`p-3 rounded-xl bg-[#020604]/70 border border-[#123D29] ${c.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="sentinel-panel rounded-xl p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-4">Real-Time API Traffic Volume</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.traffic_series || []}>
                <defs>
                  <linearGradient id="trafficEmeraldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00FF88" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#00FF88" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="trafficCriticalGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF1744" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#FF1744" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(18, 61, 41, 0.5)" />
                <XAxis dataKey="label" stroke="#8FAF9D" fontSize={11} />
                <YAxis stroke="#8FAF9D" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area type="monotone" dataKey="total" name="Total Requests" stroke="#64FFDA" fillOpacity={0.12} fill="#64FFDA" />
                <Area type="monotone" dataKey="success" name="Successful" stroke="#00FF88" fill="url(#trafficEmeraldGrad)" />
                <Area type="monotone" dataKey="blocked" name="Blocked" stroke="#FF1744" fill="url(#trafficCriticalGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Green Holographic Donut Chart */}
        <div className="sentinel-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-4">Threat Distribution</h2>
          <div className="h-64 flex flex-col items-center justify-center">
            {(data?.threat_distribution || []).length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.threat_distribution}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                    stroke="#020604"
                    strokeWidth={2}
                  >
                    {data.threat_distribution.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={entry.name === 'SQLi' || entry.name === 'BlacklistedIP' ? '#FF1744' : PIE_COLORS[idx % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-[#8FAF9D] font-mono">No active threats detected in window</p>
            )}
          </div>
        </div>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="sentinel-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-4">Successful vs Failed Requests</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.traffic_series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(18, 61, 41, 0.5)" />
                <XAxis dataKey="label" stroke="#8FAF9D" fontSize={11} />
                <YAxis stroke="#8FAF9D" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="success" name="Success" fill="#00FF88" radius={[3, 3, 0, 0]} />
                <Bar dataKey="failed" name="Failed" fill="#FF1744" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sentinel-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-4">Requests Per Minute</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.rpm_series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(18, 61, 41, 0.5)" />
                <XAxis dataKey="minute" stroke="#8FAF9D" fontSize={11} />
                <YAxis stroke="#8FAF9D" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="rpm" name="RPM" fill="#64FFDA" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sentinel-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-4">Response Latency (ms)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.traffic_series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(18, 61, 41, 0.5)" />
                <XAxis dataKey="label" stroke="#8FAF9D" fontSize={11} />
                <YAxis stroke="#8FAF9D" fontSize={11} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Line type="monotone" dataKey="avg_latency" name="Avg Latency (ms)" stroke="#39FF14" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Operational Breakdown Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="sentinel-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-3">Top Accessed Endpoints</h2>
          <div className="space-y-2.5 text-xs">
            {(data?.top_endpoints || []).map((ep) => (
              <div key={ep.endpoint} className="flex items-center justify-between p-2.5 rounded-lg bg-[#020604]/55 border border-[#123D29]">
                <span className="font-mono text-[#F0FFF5] truncate max-w-[180px]">{ep.endpoint}</span>
                <div className="flex items-center gap-3 font-mono">
                  <span className="text-[#64FFDA]">{ep.requests} req</span>
                  <span className="text-[#8FAF9D]">{ep.avg_latency}ms</span>
                </div>
              </div>
            ))}
            {(data?.top_endpoints || []).length === 0 && <p className="text-xs text-[#8FAF9D]">No endpoint traffic yet.</p>}
          </div>
        </div>

        <div className="sentinel-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-3">Most Active API Keys</h2>
          <div className="space-y-2.5 text-xs">
            {(data?.most_active_keys || []).map((k) => (
              <div key={k.id} className="flex items-center justify-between p-2.5 rounded-lg bg-[#020604]/55 border border-[#123D29]">
                <div>
                  <div className="font-medium text-[#F0FFF5]">{k.name}</div>
                  <div className="font-mono text-[11px] text-[#8FAF9D]">{k.prefix}</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#00FF88]/15 border border-[#00FF88]/30 text-[#00FF88] font-mono">
                  {k.requests} req
                </span>
              </div>
            ))}
            {(data?.most_active_keys || []).length === 0 && <p className="text-xs text-[#8FAF9D]">No API key usage recorded.</p>}
          </div>
        </div>

        <div className="sentinel-panel rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F0FFF5]">Server Health Indicators</h2>
            <Cpu className="w-4 h-4 text-[#00FF88]" />
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
            <div className="p-2.5 rounded bg-[#020604]/55 border border-[#123D29]">
              <div className="text-[#8FAF9D]">API GATEWAY</div>
              <div className="mt-1 text-[#00FF88]">{health.api_status || 'Operational'}</div>
            </div>
            <div className="p-2.5 rounded bg-[#020604]/55 border border-[#123D29]">
              <div className="text-[#8FAF9D]">DATABASE</div>
              <div className="mt-1 text-[#39FF14]">{health.database_status || 'Connected'}</div>
            </div>
            <div className="p-2.5 rounded bg-[#020604]/55 border border-[#123D29]">
              <div className="text-[#8FAF9D]">UPTIME</div>
              <div className="mt-1 text-[#F0FFF5]">{health.uptime_seconds ?? 0}s</div>
            </div>
            <div className="p-2.5 rounded bg-[#020604]/55 border border-[#123D29]">
              <div className="text-[#8FAF9D]">OPEN ALERTS</div>
              <div className="mt-1 text-[#FF1744]">{health.unresolved_alerts ?? 0}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Request Activity & Recent Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="sentinel-panel rounded-xl p-5 xl:col-span-2 overflow-hidden">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-3">Live Request Activity</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[#8FAF9D] border-b border-[#123D29]">
                <tr>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Endpoint</th>
                  <th className="py-2 pr-3">IP</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Latency</th>
                  <th className="py-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#123D29]/50 font-mono">
                {(data?.recent_logs || []).map((row) => (
                  <tr key={row.id} className="hover:bg-[#003D25]/20">
                    <td className="py-2 pr-3">
                      <span className="px-2 py-0.5 rounded bg-[#003D25]/50 border border-[#123D29] text-[#64FFDA]">
                        {row.method}
                      </span>
                    </td>
                    <td className="py-2 pr-3 max-w-[200px] truncate text-[#F0FFF5]">{row.endpoint}</td>
                    <td className="py-2 pr-3 text-[#8FAF9D]">{row.ip_address}</td>
                    <td className={`py-2 pr-3 ${row.status_code >= 400 ? 'text-[#FF1744]' : 'text-[#00FF88]'}`}>
                      {row.status_code}
                    </td>
                    <td className="py-2 pr-3 text-[#8FAF9D]">{row.response_time} ms</td>
                    <td className="py-2 text-[#8FAF9D]/80">{new Date(row.created_at).toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="sentinel-panel rounded-xl p-5">
          <h2 className="text-sm font-semibold text-[#F0FFF5] mb-3">Recent Security Alerts</h2>
          <div className="space-y-2.5 text-xs">
            {(data?.recent_alerts || []).map((a) => (
              <div key={a.id} className="p-3 rounded-lg bg-[#020604]/55 border border-[#123D29]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F0FFF5]">{a.alert_type}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                      a.severity === 'Critical'
                        ? 'bg-[#FF1744]/20 text-[#FF1744]'
                        : a.severity === 'High'
                        ? 'bg-[#FF7800]/20 text-[#FF7800]'
                        : a.severity === 'Medium'
                        ? 'bg-[#FFB020]/20 text-[#FFB020]'
                        : 'bg-[#64FFDA]/15 text-[#64FFDA]'
                    }`}
                  >
                    {a.severity}
                  </span>
                </div>
                <p className="mt-1 text-[#8FAF9D] line-clamp-2">{a.message}</p>
              </div>
            ))}
            {(data?.recent_alerts || []).length === 0 && (
              <p className="text-xs text-[#8FAF9D]">No security alerts triggered.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
