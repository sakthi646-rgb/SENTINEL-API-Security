import React, { useState } from 'react';
import { BookOpen, ExternalLink, Play, ShieldAlert } from 'lucide-react';
import axios from 'axios';
import { API_BASE_URL } from '../services/api';

const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/, '');

export default function ApiDocsPage() {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [endpoint, setEndpoint] = useState('/demo/data');
  const [payloadText, setPayloadText] = useState('{"message": "Hello SENTINEL Gateway", "tag": "probe"}');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const runGatewayProbe = async (e) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    const headers = apiKeyInput.trim() ? { 'X-API-Key': apiKeyInput.trim() } : {};
    try {
      const res =
        endpoint === '/demo/data'
          ? await axios.get(`${API_BASE_URL}${endpoint}`, { headers })
          : await axios.post(`${API_BASE_URL}${endpoint}`, JSON.parse(payloadText || '{}'), { headers });
      setResult({
        status: res.status,
        headers: {
          'X-RateLimit-Limit': res.headers['x-ratelimit-limit'],
          'X-RateLimit-Remaining': res.headers['x-ratelimit-remaining'],
          'X-RateLimit-Reset': res.headers['x-ratelimit-reset'],
        },
        body: res.data,
      });
    } catch (err) {
      setResult({
        status: err.response?.status || 'Network Error',
        headers: err.response?.headers || {},
        body: err.response?.data || { detail: err.message },
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-[#F0FFF5] flex items-center gap-2.5">
            <BookOpen className="w-6 h-6 text-[#64FFDA]" /> API Documentation &amp; Gateway Simulator
          </h1>
          <p className="text-sm text-[#8FAF9D]">OpenAPI specifications plus a live interactive test bench for X-API-Key, WAF &amp; Rate Limiting</p>
        </div>
        <div className="flex gap-2">
          <a href={`${BACKEND_ORIGIN}/docs`} target="_blank" rel="noreferrer" className="sentinel-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs">
            Swagger UI <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a href={`${BACKEND_ORIGIN}/redoc`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#123D29] text-xs text-[#F0FFF5] hover:border-[#00FF88]">
            ReDoc <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Live Demo Gateway Sandbox */}
      <form onSubmit={runGatewayProbe} className="sentinel-panel rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F0FFF5]">Live Gateway Probe (Demonstrates Auth, Permissions, WAF &amp; 429)</h2>
          <button
            type="button"
            onClick={() => {
              setEndpoint('/demo/echo');
              setPayloadText('{"message": "SELECT * FROM users UNION SELECT password --", "tag": "sqli-test"}');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#FF1744]/45 text-[11px] text-[#FF1744] hover:bg-[#FF1744]/10"
          >
            <ShieldAlert className="w-3 h-3" /> Load SQLi Test Payload
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-[#8FAF9D] mb-1">X-API-Key Header</label>
            <input
              type="text"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Paste raw snt_live_... key generated on API Keys page"
              className="w-full px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] font-mono text-[#F0FFF5] focus:border-[#00FF88] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[#8FAF9D] mb-1">Protected Demo Endpoint</label>
            <select value={endpoint} onChange={(e) => setEndpoint(e.target.value)} className="w-full px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] font-mono text-[#F0FFF5]">
              <option value="/demo/data">GET /api/v1/demo/data (requires demo:read)</option>
              <option value="/demo/echo">POST /api/v1/demo/echo (requires demo:write)</option>
              <option value="/demo/sensitive">POST /api/v1/demo/sensitive (10 req/min rule)</option>
            </select>
          </div>
        </div>

        {endpoint !== '/demo/data' && (
          <div className="text-xs">
            <label className="block text-[#8FAF9D] mb-1">JSON Body</label>
            <textarea
              rows={3}
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              className="w-full p-3 rounded-lg bg-[#020604] border border-[#123D29] font-mono text-[#F0FFF5]"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="sentinel-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs"
        >
          <Play className="w-3.5 h-3.5" /> {loading ? 'Dispatching...' : 'Send Gateway Request'}
        </button>

        {result && (
          <div className="p-4 rounded-lg bg-[#020604]/85 border border-[#123D29] space-y-2 text-xs font-mono">
            <div className={Number(result.status) >= 400 ? 'text-[#FF1744] font-bold' : 'text-[#00FF88] font-bold'}>
              HTTP Status: {result.status}
            </div>
            <pre className="text-[#8FAF9D] overflow-x-auto">{JSON.stringify(result, null, 2)}</pre>
          </div>
        )}
      </form>

      <div className="sentinel-panel rounded-xl p-6 text-xs space-y-2 font-mono">
        <h2 className="font-sans text-sm font-semibold text-[#F0FFF5] mb-3">REST API Endpoint Inventory (/api/v1)</h2>
        {[
          'POST /auth/register · POST /auth/login · POST /auth/refresh · POST /auth/logout · GET /auth/me',
          'GET/POST /keys · GET/PATCH/DELETE /keys/{id} · POST /keys/{id}/rotate · GET /keys/{id}/usage',
          'GET/POST /rate-limits · PATCH/DELETE /rate-limits/{id} · GET /rate-limits/usage',
          'GET /alerts · PATCH /alerts/{id}/resolve · PATCH /alerts/{id}/reopen',
          'GET/POST /security-rules · PATCH/DELETE /security-rules/{id}',
          'GET/POST/PATCH/DELETE /whitelist · GET/POST/PATCH/DELETE /blacklist · GET /ip-management/audit',
          'GET /dashboard/stats · GET /logs · GET /logs/export · GET /analytics · GET /analytics/export/pdf · GET /health · WS /ws/monitoring',
        ].map((line) => (
          <div key={line} className="p-2.5 rounded bg-[#020604]/55 border border-[#123D29] text-[#8FAF9D]">{line}</div>
        ))}
      </div>
    </div>
  );
}
