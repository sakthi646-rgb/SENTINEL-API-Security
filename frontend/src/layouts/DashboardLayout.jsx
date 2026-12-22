import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Gauge,
  Globe,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import ShieldLogo from '../components/ShieldLogo';
import NetworkParticlesBg from '../components/NetworkParticlesBg';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const NAV_ITEMS = [
  { num: '01', label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { num: '02', label: 'API Keys', path: '/keys', icon: KeyRound },
  { num: '03', label: 'Rate Limiting', path: '/rate-limiting', icon: Gauge },
  { num: '04', label: 'Live Monitoring', path: '/monitoring', icon: Activity },
  { num: '05', label: 'Security Alerts', path: '/alerts', icon: ShieldAlert },
  { num: '06', label: 'IP Management', path: '/ip-management', icon: Globe },
  { num: '07', label: 'Security Rules', path: '/security-rules', icon: ShieldCheck },
  { num: '08', label: 'Request Logs', path: '/logs', icon: FileText },
  { num: '09', label: 'Analytics', path: '/analytics', icon: BarChart3 },
  { num: '10', label: 'User Management', path: '/users', icon: Users, adminOnly: true },
  { num: '11', label: 'API Documentation', path: '/docs-portal', icon: BookOpen },
  { num: '12', label: 'Settings', path: '/settings', icon: Settings },
];

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [healthOk, setHealthOk] = useState(true);
  const [unresolvedAlerts, setUnresolvedAlerts] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [nowText, setNowText] = useState(() => new Date().toLocaleString());
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowText(new Date().toLocaleString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const pollHeaderStats = async () => {
      try {
        const [hRes, aRes] = await Promise.all([
          api.get('/health'),
          api.get('/alerts?resolved=false&page_size=1'),
        ]);
        if (!active) return;
        setHealthOk(hRes.status === 200);
        setUnresolvedAlerts(aRes.data?.unresolved_count ?? 0);
      } catch {
        if (active) setHealthOk(false);
      }
    };
    pollHeaderStats();
    const id = setInterval(pollHeaderStats, 15000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  const handleGlobalSearch = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/logs?search=${encodeURIComponent(searchQuery.trim())}`);
    setSearchQuery('');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'ADMIN');

  const renderSidebarLinks = (isMobile = false) => (
    <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1" aria-label="Primary SOC Navigation">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={() => isMobile && setMobileOpen(false)}
            className={({ isActive }) =>
              `group flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-[#006B40]/55 to-[#003D25]/35 text-[#F0FFF5] border border-[#00FF88]/45 shadow-[0_0_18px_rgba(0,255,136,0.14)]'
                  : 'text-[#8FAF9D] hover:text-[#F0FFF5] hover:bg-[#003D25]/25 border border-transparent'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-[#00FF88]' : 'text-current group-hover:text-[#00FF88]'
                  }`}
                />
                {(!collapsed || isMobile) && (
                  <>
                    <span className="text-[10px] font-mono text-[#64FFDA]/70">{item.num}</span>
                    <span className="truncate">{item.label}</span>
                  </>
                )}
              </>
            )}
          </NavLink>
        );
      })}

      <div className="pt-3 mt-3 border-t border-[#123D29]">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-[#8FAF9D] hover:text-[#FF1744] hover:bg-[#FF1744]/10 transition-all"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && (
            <>
              <span className="text-[10px] font-mono text-[#8FAF9D]/60">13</span>
              <span>Logout</span>
            </>
          )}
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#020604] text-[#F0FFF5] sentinel-grid-bg relative flex">
      <NetworkParticlesBg />

      {/* Desktop Collapsible Black & Emerald Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 z-30 border-r border-[#123D29] bg-[#050D09]/95 backdrop-blur-xl transition-all duration-200 ${
          collapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 border-b border-[#123D29] flex items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <ShieldLogo size={32} />
            {!collapsed && (
              <div className="leading-tight">
                <div className="font-brand font-bold tracking-[0.16em] text-sm text-[#F0FFF5] sentinel-brand-glow">
                  SENTINEL
                </div>
                <div className="text-[10px] font-mono text-[#00FF88] uppercase tracking-wider">
                  Emerald SOC
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
            className="p-1.5 rounded-md border border-[#123D29] text-[#8FAF9D] hover:text-[#00FF88] hover:border-[#00FF88]/50"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {renderSidebarLinks(false)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#020604]/80" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-[#050D09] border-r border-[#123D29] flex flex-col z-10">
            <div className="h-16 px-4 border-b border-[#123D29] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldLogo size={30} />
                <span className="font-brand font-bold tracking-[0.16em] text-sm text-[#F0FFF5]">
                  SENTINEL
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close mobile menu"
                className="p-1.5 text-[#8FAF9D] hover:text-[#00FF88]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarLinks(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 z-10">
        <header className="h-16 sticky top-0 z-20 border-b border-[#123D29] bg-[#050D09]/90 backdrop-blur-xl px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-[#123D29] text-[#F0FFF5] hover:border-[#00FF88]"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#091710] border border-[#123D29] text-xs font-mono">
              <span
                className={`w-2 h-2 rounded-full ${
                  healthOk
                    ? 'bg-[#00FF88] shadow-[0_0_8px_#00FF88]'
                    : 'bg-[#FF1744] shadow-[0_0_8px_#FF1744]'
                }`}
              />
              <span className={healthOk ? 'text-[#00FF88]' : 'text-[#FF1744]'}>
                {healthOk ? 'System Healthy' : 'Degraded'}
              </span>
            </div>

            <form onSubmit={handleGlobalSearch} className="hidden md:flex items-center relative w-64 lg:w-80">
              <Search className="w-4 h-4 text-[#8FAF9D] absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search endpoints, IPs, threats..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[#020604]/85 border border-[#123D29] text-xs text-[#F0FFF5] placeholder-[#8FAF9D]/60 focus:outline-none focus:border-[#00FF88]"
              />
            </form>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden xl:flex items-center gap-1.5 text-xs font-mono text-[#8FAF9D]">
              <Clock className="w-3.5 h-3.5 text-[#00FF88]" />
              <span>{nowText}</span>
            </div>

            <Link
              to="/alerts"
              aria-label="Security Alerts"
              className="relative p-2 rounded-lg border border-[#123D29] bg-[#091710] text-[#8FAF9D] hover:text-[#00FF88] hover:border-[#00FF88]/50 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unresolvedAlerts > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF1744] text-[10px] font-bold text-white flex items-center justify-center shadow-critical">
                  {unresolvedAlerts > 99 ? '99+' : unresolvedAlerts}
                </span>
              )}
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg border border-[#123D29] bg-[#091710] hover:border-[#00FF88]/50 transition-colors"
              >
                <div className="w-7 h-7 rounded-md bg-gradient-to-br from-[#00FF88] to-[#006B40] flex items-center justify-center text-xs font-bold text-[#020604]">
                  {(user?.username || 'U').slice(0, 2).toUpperCase()}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-xs font-semibold text-[#F0FFF5]">{user?.username}</div>
                  <div className="text-[10px] font-mono text-[#00FF88]">{user?.role}</div>
                </div>
              </button>

              {profileMenuOpen && (
                <div
                  onMouseLeave={() => setProfileMenuOpen(false)}
                  className="absolute right-0 mt-2 w-48 sentinel-panel rounded-xl py-1.5 shadow-panel z-40 border border-[#123D29]"
                >
                  <Link
                    to="/profile"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-xs text-[#8FAF9D] hover:bg-[#003D25]/40 hover:text-[#F0FFF5]"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-[#64FFDA]" /> Profile &amp; Sessions
                  </Link>
                  <Link
                    to="/settings"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-xs text-[#8FAF9D] hover:bg-[#003D25]/40 hover:text-[#F0FFF5]"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#FFB020]" /> System Settings
                  </Link>
                  <div className="my-1 border-t border-[#123D29]" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-[#FF1744] hover:bg-[#FF1744]/10 text-left"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
