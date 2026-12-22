import React, { useCallback, useEffect, useState } from 'react';
import { LockOpen, Plus, Trash2, Users } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import ConfirmDialog from '../components/ConfirmDialog';

export default function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();

  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({
    full_name: '',
    username: '',
    email: '',
    password: '',
    role: 'DEVELOPER',
  });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadUsers = useCallback(async () => {
    try {
      const res = await api.get('/users');
      setUsers(res.data || []);
    } catch {
      addToast('Administrator access required to view users.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/users', form);
      setForm({ full_name: '', username: '', email: '', password: '', role: 'DEVELOPER' });
      addToast('User provisioned.', 'success');
      loadUsers();
    } catch (err) {
      addToast(err.response?.data?.detail || 'Failed to create user.', 'error');
    }
  };

  const updateUserField = async (id, patch) => {
    try {
      await api.patch(`/users/${id}`, patch);
      addToast('User updated.', 'success');
      loadUsers();
    } catch (err) {
      addToast(err.response?.data?.detail || 'Update failed.', 'error');
    }
  };

  const deleteUser = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/users/${deleteTarget.id}`);
      addToast(`User ${deleteTarget.username} deleted.`, 'warning');
      setDeleteTarget(null);
      loadUsers();
    } catch (err) {
      addToast(err.response?.data?.detail || 'Delete failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-[#F0FFF5] flex items-center gap-2.5">
          <Users className="w-6 h-6 text-[#00FF88]" /> User &amp; RBAC Management
        </h1>
        <p className="text-sm text-[#8FAF9D]">Manage operator accounts, role assignments (ADMIN, DEVELOPER, VIEWER) &amp; lockouts</p>
      </div>

      <form onSubmit={handleCreate} className="sentinel-panel rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
        <input type="text" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Full name" className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]" />
        <input type="text" required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="Username" className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]" />
        <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]" />
        <input type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Strong password" className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]" />
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="px-3 py-2 rounded-lg bg-[#020604] border border-[#123D29] text-[#F0FFF5]">
          <option value="DEVELOPER">DEVELOPER</option>
          <option value="VIEWER">VIEWER</option>
          <option value="ADMIN">ADMIN</option>
        </select>
        <button type="submit" className="sentinel-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg">
          <Plus className="w-4 h-4" /> Provision
        </button>
      </form>

      <div className="sentinel-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#020604]/70 text-[#8FAF9D] border-b border-[#123D29]">
              <tr>
                <th className="py-3 px-4">Operator</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Failed Logins</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#123D29]/50">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#003D25]/20">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#F0FFF5]">{u.full_name}</div>
                    <div className="font-mono text-[#8FAF9D]">@{u.username}</div>
                  </td>
                  <td className="py-3 px-4 text-[#8FAF9D]">{u.email}</td>
                  <td className="py-3 px-4">
                    <select
                      value={u.role}
                      disabled={u.id === currentUser?.id}
                      onChange={(e) => updateUserField(u.id, { role: e.target.value })}
                      className="px-2 py-1 rounded bg-[#020604] border border-[#123D29] text-[#F0FFF5] font-mono"
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="DEVELOPER">DEVELOPER</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      disabled={u.id === currentUser?.id}
                      onClick={() => updateUserField(u.id, { is_active: !u.is_active })}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        u.is_active ? 'bg-[#00FF88]/15 text-[#00FF88]' : 'bg-[#FF1744]/15 text-[#FF1744]'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Suspended'}
                    </button>
                  </td>
                  <td className="py-3 px-4 font-mono">{u.failed_login_attempts}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {u.locked_until && (
                      <button
                        type="button"
                        onClick={() => updateUserField(u.id, { unlock_account: true })}
                        title="Unlock Account"
                        className="p-1.5 rounded border border-[#FFB020]/40 text-[#FFB020]"
                      >
                        <LockOpen className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {u.id !== currentUser?.id && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(u)}
                        className="p-1.5 rounded border border-[#FF1744]/35 text-[#FF1744]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Operator Account?"
        message={`Permanently delete @${deleteTarget?.username} and revoke all associated API keys?`}
        confirmLabel="Delete Account"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={deleteUser}
      />
    </div>
  );
}
