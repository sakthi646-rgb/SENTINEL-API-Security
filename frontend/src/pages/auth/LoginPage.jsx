import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Cpu,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Terminal,
  User,
} from 'lucide-react';
import { motion } from 'framer-motion';
import ShieldLogo from '../../components/ShieldLogo';
import NetworkParticlesBg from '../../components/NetworkParticlesBg';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const CIPHER_TELEMETRY = [
  { label: 'TOKEN DIGEST', value: 'HS256 · SHA-256 SEALED' },
  { label: 'RATE QUOTA ENGINE', value: 'ATOMIC DB LOCKS' },
  { label: 'GATEWAY DEFENSE', value: 'WAF + IPv4/IPv6 CIDR' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = location.state?.from?.pathname || '/dashboard';

  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      await login(usernameOrEmail.trim(), password);
      addToast('Authenticated to SENTINEL Cyber Command.', 'success');
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      const msg = err.response?.data?.detail || 'Authentication failed. Check your credentials.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#020604] text-[#F0FFF5] sentinel-grid-bg relative flex items-center justify-center p-4 lg:p-8 overflow-hidden">
      <NetworkParticlesBg />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden border border-[#123D29] shadow-panel bg-[#050D09]/85 backdrop-blur-xl">
        {/* Left Pane: 3D Green Shield + Floating Encrypted Telemetry + Network & SENTINEL Branding */}
        <div className="lg:col-span-6 relative p-8 lg:p-10 flex flex-col justify-between bg-gradient-to-br from-[#003D25]/45 via-[#050D09] to-[#020604] border-b lg:border-b-0 lg:border-r border-[#123D29] overflow-hidden">
          <div className="pointer-events-none absolute -top-16 -left-16 w-64 h-64 rounded-full bg-[#00FF88]/10 blur-3xl" />

          <div className="flex items-center gap-3">
            <ShieldLogo size={38} pulse={false} />
            <div>
              <div className="font-brand text-xl font-extrabold tracking-[0.2em] text-[#F0FFF5] sentinel-brand-glow">
                SENTINEL
              </div>
              <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-[#64FFDA]">
                Secure. Monitor. Protect.
              </div>
            </div>
          </div>

          {/* Centerpiece Animated 3D Green Shield & Orbit */}
          <div className="my-8 flex flex-col items-center text-center relative">
            <div className="relative flex items-center justify-center">
              <div className="absolute w-44 h-44 rounded-full border border-[#00FF88]/20 animate-spin" style={{ animationDuration: '24s' }} />
              <div className="absolute w-56 h-56 rounded-full border border-dashed border-[#64FFDA]/15 animate-spin" style={{ animationDuration: '36s', animationDirection: 'reverse' }} />
              <ShieldLogo size={126} threeD />
            </div>

            <h2 className="mt-6 font-display text-xl font-bold text-[#F0FFF5]">
              Autonomous API Perimeter Defense
            </h2>
            <p className="mt-2 text-xs text-[#8FAF9D] max-w-sm leading-relaxed">
              Centralized identity enforcement, atomic quota throttling, injection firewall inspection, and live telemetry streaming.
            </p>
          </div>

          {/* Floating Encrypted Data Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {CIPHER_TELEMETRY.map((item, i) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 * i }}
                className="p-2.5 rounded-lg bg-[#091710]/85 border border-[#123D29] text-[10px] font-mono"
              >
                <div className="flex items-center gap-1.5 text-[#8FAF9D]">
                  {i === 0 ? <Lock className="w-3 h-3 text-[#00FF88]" /> : i === 1 ? <Cpu className="w-3 h-3 text-[#64FFDA]" /> : <Terminal className="w-3 h-3 text-[#39FF14]" />}
                  <span>{item.label}</span>
                </div>
                <div className="mt-1 text-[#00FF88] truncate">{item.value}</div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Right Pane: Dark Glass Auth Form */}
        <div className="lg:col-span-6 p-8 lg:p-10 flex flex-col justify-center bg-[#091710]/70">
          <div className="mb-6">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#003D25]/60 border border-[#123D29] text-[10px] font-mono uppercase tracking-wider text-[#00FF88]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#39FF14]" /> Operator Clearance Required
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold text-[#F0FFF5]">
              Access Command Console
            </h1>
            <p className="mt-1 text-xs text-[#8FAF9D]">
              Enter verified credentials to obtain an encrypted JWT session.
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 flex items-start gap-2.5 p-3 rounded-lg border border-[#FF1744]/50 bg-[#FF1744]/10 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-[#FF1744] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-ident" className="block text-xs font-medium text-[#8FAF9D] mb-1.5">
                Username or Email
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#8FAF9D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-ident"
                  type="text"
                  required
                  autoComplete="username"
                  value={usernameOrEmail}
                  onChange={(e) => setUsernameOrEmail(e.target.value)}
                  placeholder="operator@domain.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#020604]/90 border border-[#123D29] text-sm text-[#F0FFF5] placeholder-[#8FAF9D]/50 focus:outline-none focus:border-[#00FF88] focus:shadow-[0_0_16px_rgba(0,255,136,0.2)] transition-all"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="text-xs font-medium text-[#8FAF9D]">
                  Password
                </label>
                <Link to="/forgot-password" className="text-xs text-[#64FFDA] hover:text-[#00FF88] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8FAF9D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg bg-[#020604]/90 border border-[#123D29] text-sm text-[#F0FFF5] placeholder-[#8FAF9D]/50 focus:outline-none focus:border-[#00FF88] focus:shadow-[0_0_16px_rgba(0,255,136,0.2)] transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8FAF9D] hover:text-[#00FF88]"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              data-magnetic
              className="sentinel-btn-primary w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{submitting ? 'Authenticating...' : 'Sign In to SENTINEL'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#123D29] text-center text-xs text-[#8FAF9D]">
            Need developer gateway access?{' '}
            <Link to="/register" className="text-[#00FF88] font-semibold hover:underline">
              Create Operator Account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
