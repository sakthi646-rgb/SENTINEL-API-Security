import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Check, Lock, Mail, User, UserPlus } from 'lucide-react';
import ShieldLogo from '../../components/ShieldLogo';
import NetworkParticlesBg from '../../components/NetworkParticlesBg';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const checks = useMemo(
    () => [
      { label: 'At least 8 characters', ok: form.password.length >= 8 },
      { label: 'Uppercase letter', ok: /[A-Z]/.test(form.password) },
      { label: 'Lowercase letter', ok: /[a-z]/.test(form.password) },
      { label: 'Numeric digit', ok: /\d/.test(form.password) },
      { label: 'Special character', ok: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(form.password) },
    ],
    [form.password]
  );

  const strengthCount = checks.filter((c) => c.ok).length;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (form.password !== form.confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await register({
        full_name: form.full_name,
        email: form.email,
        username: form.username,
        password: form.password,
      });
      addToast('Account created cleanly! Sign in to continue.', 'success');
      navigate('/login');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Registration failed. Review inputs.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020604] text-[#F0FFF5] sentinel-grid-bg relative flex items-center justify-center p-4">
      <NetworkParticlesBg />

      <div className="relative z-10 w-full max-w-md sentinel-panel rounded-2xl p-8 shadow-panel border border-[#123D29]">
        <div className="flex items-center gap-3 mb-6">
          <ShieldLogo size={40} threeD />
          <div>
            <h1 className="font-display text-xl font-bold text-[#F0FFF5]">Operator Registration</h1>
            <p className="text-xs text-[#8FAF9D]">Accounts default to DEVELOPER gateway permissions</p>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-4 flex items-start gap-2.5 p-3 rounded-lg border border-[#FF1744]/50 bg-[#FF1744]/10 text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 text-[#FF1744] shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#8FAF9D] mb-1">Full Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-[#8FAF9D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                placeholder="Jane Doe"
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#020604]/90 border border-[#123D29] text-sm text-[#F0FFF5] focus:outline-none focus:border-[#00FF88]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#8FAF9D] mb-1">Username</label>
              <input
                type="text"
                required
                pattern="[a-zA-Z0-9_.-]+"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="jane_sec"
                className="w-full px-3 py-2 rounded-lg bg-[#020604]/90 border border-[#123D29] text-sm text-[#F0FFF5] focus:outline-none focus:border-[#00FF88]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8FAF9D] mb-1">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8FAF9D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="jane@company.com"
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#020604]/90 border border-[#123D29] text-sm text-[#F0FFF5] focus:outline-none focus:border-[#00FF88]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#8FAF9D] mb-1">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8FAF9D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#020604]/90 border border-[#123D29] text-sm text-[#F0FFF5] focus:outline-none focus:border-[#00FF88]"
              />
            </div>
            <div className="mt-2 flex gap-1">
              {[1, 2, 3, 4, 5].map((lvl) => (
                <div
                  key={lvl}
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    strengthCount >= lvl
                      ? strengthCount >= 4
                        ? 'bg-[#00FF88]'
                        : 'bg-[#FFB020]'
                      : 'bg-[#123D29]'
                  }`}
                />
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 text-[11px]">
              {checks.map((c) => (
                <div key={c.label} className={`flex items-center gap-1 ${c.ok ? 'text-[#00FF88]' : 'text-[#8FAF9D]/60'}`}>
                  <Check className="w-3 h-3" />
                  <span>{c.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#8FAF9D] mb-1">Confirm Password</label>
            <input
              type="password"
              required
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#020604]/90 border border-[#123D29] text-sm text-[#F0FFF5] focus:outline-none focus:border-[#00FF88]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || strengthCount < 5}
            className="sentinel-btn-primary w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            <span>{submitting ? 'Provisioning...' : 'Register Account'}</span>
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#123D29] text-center text-xs text-[#8FAF9D]">
          Already verified?{' '}
          <Link to="/login" className="text-[#00FF88] font-semibold hover:underline">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
