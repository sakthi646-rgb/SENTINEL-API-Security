import React, { useEffect, useState } from 'react';
import { Activity, Save, Settings } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function SettingsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [settings, setSettings] = useState(null);
  const [descriptions, setDescriptions] = useState({});

  useEffect(() => {
    api
      .get('/settings')
      .then((res) => {
        setSettings(res.data.settings || {});
        setDescriptions(res.data.descriptions || {});
      })
      .catch(() => addToast('Failed to load system settings.', 'error'));
  }, [addToast]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const res = await api.patch('/settings', settings);
      setSettings(res.data.settings);
      addToast('Global security policy settings persisted.', 'success');
    } catch (err) {
      addToast(err.response?.data?.detail || 'Only ADMIN can save settings.', 'error');
    }
  };

  if (!settings) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-[#F0FFF5] flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-[#FFB020]" /> System Security Settings &amp; Prometheus
        </h1>
        <p className="text-sm text-[#8FAF9D]">Configure runtime thresholds, telemetry retention &amp; observability</p>
      </div>

      <form onSubmit={handleSave} className="sentinel-panel rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {Object.entries(settings).map(([key, val]) => (
            <div key={key} className="p-3.5 rounded-lg bg-[#020604]/60 border border-[#123D29] space-y-1.5">
              <label className="block font-mono text-[#F0FFF5]">{key}</label>
              <p className="text-[11px] text-[#8FAF9D]">{descriptions[key]}</p>
              {typeof val === 'boolean' ? (
                <label className="inline-flex items-center gap-2 mt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={val}
                    onChange={(e) => setSettings({ ...settings, [key]: e.target.checked })}
                  />
                  <span className={val ? 'text-[#00FF88]' : 'text-[#8FAF9D]'}>{val ? 'Enabled' : 'Disabled'}</span>
                </label>
              ) : (
                <input
                  type="number"
                  disabled={!isAdmin}
                  value={val}
                  onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 rounded bg-[#050D09] border border-[#123D29] text-[#F0FFF5] font-mono focus:border-[#00FF88] focus:outline-none"
                />
              )}
            </div>
          ))}
        </div>

        {isAdmin && (
          <button type="submit" className="sentinel-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs">
            <Save className="w-4 h-4" /> Save Configuration
          </button>
        )}
      </form>

      <div className="sentinel-panel rounded-xl p-6 space-y-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-[#F0FFF5]">
          <Activity className="w-4 h-4 text-[#00FF88]" /> Prometheus Metrics Endpoint
        </div>
        <p className="text-[#8FAF9D]">
          Scrapable endpoint <code className="text-[#64FFDA]">GET /metrics</code> is protected via ADMIN JWT Bearer or <code className="text-[#64FFDA]">X-Metrics-Token</code> header. See <code className="text-[#F0FFF5]">monitoring/prometheus.yml</code> and <code className="text-[#F0FFF5]">monitoring/grafana/dashboards/sentinel_overview.json</code>.
        </p>
      </div>
    </div>
  );
}
