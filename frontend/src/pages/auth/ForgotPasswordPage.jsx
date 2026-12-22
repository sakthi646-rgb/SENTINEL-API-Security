import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, Send } from 'lucide-react';
import ShieldLogo from '../../components/ShieldLogo';
import NetworkParticlesBg from '../../components/NetworkParticlesBg';
import api from '../../services/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [devToken, setDevToken] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatusMsg('');
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setStatusMsg(res.data.detail);
      if (res.data.dev_reset_token) {
        setDevToken(res.data.dev_reset_token);
      }
    } catch (err) {
      setStatusMsg(err.response?.data?.detail || 'Unable to process password reset request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020604] text-[#F0FFF5] sentinel-grid-bg relative flex items-center justify-center p-4">
      <NetworkParticlesBg />
      <div className="relative z-10 w-full max-w-md sentinel-panel rounded-2xl p-8 border border-[#123D29] shadow-panel">
        <div className="flex items-center gap-3 mb-5">
          <ShieldLogo size={38} threeD />
          <div>
            <h1 className="font-display text-xl font-bold text-[#F0FFF5]">Password Recovery</h1>
            <p className="text-xs text-[#8FAF9D]">Request a single-use cryptographic reset token</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8FAF9D] mb-1">Registered Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#8FAF9D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@domain.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#020604]/90 border border-[#123D29] text-sm text-[#F0FFF5] focus:outline-none focus:border-[#00FF88]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="sentinel-btn-primary w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm"
          >
            <Send className="w-4 h-4" />
            <span>{loading ? 'Sending...' : 'Issue Reset Token'}</span>
          </button>
        </form>

        {statusMsg && (
          <div className="mt-4 p-3 rounded-lg bg-[#050D09] border border-[#00FF88]/40 text-xs text-[#F0FFF5] space-y-2">
            <p>{statusMsg}</p>
            {devToken && (
              <div className="p-2 rounded bg-[#020604] font-mono text-[11px] break-all text-[#64FFDA]">
                DEV MODE TOKEN: {devToken} —{' '}
                <Link to={`/reset-password?token=${encodeURIComponent(devToken)}`} className="underline text-[#00FF88]">
                  Proceed to Reset →
                </Link>
              </div>
            )}
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-[#123D29] flex justify-between text-xs text-[#8FAF9D]">
          <Link to="/login" className="inline-flex items-center gap-1 hover:text-[#00FF88]">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Login
          </Link>
          <Link to="/reset-password" className="text-[#00FF88] hover:underline">
            Have a token?
          </Link>
        </div>
      </div>
    </div>
  );
}
