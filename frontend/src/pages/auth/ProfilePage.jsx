import React, { useEffect, useState } from 'react';
import { KeyRound, Laptop, Save, Trash2, User } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const { addToast } = useToast();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [passwords, setPasswords] = useState({ current_password: '', new_password: '' });
  const [sessions, setSessions] = useState([]);

  const loadSessions = async () => {
    try {
      const res = await api.get('/auth/sessions');
      setSessions(res.data || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      await api.patch('/auth/me', { full_name: fullName, email });
      await refreshProfile();
      addToast('Profile details updated.', 'success');
    } catch (err) {
      addToast(err.response?.data?.detail || 'Failed to update profile.', 'error');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/change-password', passwords);
      setPasswords({ current_password: '', new_password: '' });
      addToast('Password updated securely.', 'success');
    } catch (err) {
      addToast(err.response?.data?.detail || 'Failed to update password.', 'error');
    }
  };

  const handleRevokeSession = async (id) => {
    try {
      await api.delete(`/auth/sessions/${id}`);
      addToast('Session terminated.', 'info');
      loadSessions();
    } catch {
      addToast('Could not revoke session.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-[#F0FFF5]">Operator Profile &amp; Active Sessions</h1>
        <p className="text-sm text-[#8FAF9D]">Manage account identity, credentials, and JWT refresh sessions</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveProfile} className="sentinel-panel rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F0FFF5]">
            <User className="w-4 h-4 text-[#00FF88]" /> Identity Details
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs font-mono text-[#8FAF9D] bg-[#020604]/60 p-3 rounded-lg border border-[#123D29]">
            <div>USERNAME: <span className="text-[#F0FFF5]">{user?.username}</span></div>
            <div>ROLE: <span className="text-[#00FF88]">{user?.role}</span></div>
          </div>
          <div>
            <label className="block text-xs text-[#8FAF9D] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-sm text-[#F0FFF5] focus:border-[#00FF88] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#8FAF9D] mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-sm text-[#F0FFF5] focus:border-[#00FF88] focus:outline-none"
            />
          </div>
          <button type="submit" className="sentinel-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm">
            <Save className="w-4 h-4" /> Save Profile
          </button>
        </form>

        <form onSubmit={handleChangePassword} className="sentinel-panel rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F0FFF5]">
            <KeyRound className="w-4 h-4 text-[#FFB020]" /> Change Password
          </div>
          <div>
            <label className="block text-xs text-[#8FAF9D] mb-1">Current Password</label>
            <input
              type="password"
              required
              value={passwords.current_password}
              onChange={(e) => setPasswords({ ...passwords, current_password: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-sm text-[#F0FFF5] focus:border-[#00FF88] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#8FAF9D] mb-1">New Strong Password</label>
            <input
              type="password"
              required
              value={passwords.new_password}
              onChange={(e) => setPasswords({ ...passwords, new_password: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-sm text-[#F0FFF5] focus:border-[#00FF88] focus:outline-none"
            />
          </div>
          <button type="submit" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#003D25] border border-[#00FF88]/40 hover:bg-[#006B40] text-sm font-medium text-[#F0FFF5] transition-colors">
            Update Password
          </button>
        </form>
      </div>

      <div className="sentinel-panel rounded-xl p-6">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F0FFF5] mb-4">
          <Laptop className="w-4 h-4 text-[#64FFDA]" /> Active Refresh Sessions ({sessions.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[#8FAF9D] border-b border-[#123D29]">
              <tr>
                <th className="py-2 pr-4">Session JTI</th>
                <th className="py-2 pr-4">IP Address</th>
                <th className="py-2 pr-4">User Agent</th>
                <th className="py-2 pr-4">Expires</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123D29]/50">
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-4 font-mono text-[#64FFDA]">{s.jti.slice(0, 14)}…</td>
                  <td className="py-2.5 pr-4 font-mono">{s.ip_address || '127.0.0.1'}</td>
                  <td className="py-2.5 pr-4 max-w-xs truncate text-[#8FAF9D]">{s.user_agent || 'Browser Session'}</td>
                  <td className="py-2.5 pr-4 font-mono text-[#8FAF9D]">{new Date(s.expires_at).toLocaleString()}</td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleRevokeSession(s.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#FF1744]/40 text-[#FF1744] hover:bg-[#FF1744]/15"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Revoke
                    </button>
                  </td>
                </tr>
              ))}
              {sessions.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#8FAF9D]">No active sessions recorded.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
