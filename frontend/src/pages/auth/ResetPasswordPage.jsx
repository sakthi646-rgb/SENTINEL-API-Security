import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, ShieldCheck } from 'lucide-react';
import ShieldLogo from '../../components/ShieldLogo';
import NetworkParticlesBg from '../../components/NetworkParticlesBg';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [token, setToken] = useState(() => searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    try {
      await api.post('/auth/reset-password', { token: token.trim(), new_password: newPassword });
      addToast('Password reset complete. All prior sessions revoked.', 'success');
      navigate('/login');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Invalid or expired reset token.');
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
            <h1 className="font-display text-xl font-bold text-[#F0FFF5]">Reset Credentials</h1>
            <p className="text-xs text-[#8FAF9D]">Apply a new strong password and invalidate stale sessions</p>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-[#FF1744]/15 border border-[#FF1744]/45 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8FAF9D] mb-1">Reset Token</label>
            <input
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste single-use reset token"
              className="w-full px-3 py-2.5 rounded-lg bg-[#020604]/90 border border-[#123D29] text-xs font-mono text-[#F0FFF5] focus:outline-none focus:border-[#00FF88]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#8FAF9D] mb-1">New Strong Password</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#8FAF9D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#020604]/90 border border-[#123D29] text-sm text-[#F0FFF5] focus:outline-none focus:border-[#00FF88]"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="sentinel-btn-primary w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{loading ? 'Updating...' : 'Reset Password'}</span>
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#123D29] text-center text-xs text-[#8FAF9D]">
          <Link to="/login" className="text-[#00FF88] hover:underline">Return to Sign In</Link>
        </div>
      </div>
    </div>
  );
}
