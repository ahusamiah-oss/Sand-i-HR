import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../LanguageSwitcher/LanguageSwitcher';
import {
  LayoutDashboard,
  Users,
  Megaphone,
  Clock,
  Calendar,
  DollarSign,
  FileText,
  UserCog,
  Settings,
  User,
  LogOut,
  Menu,
  X,
  ClipboardList,
  Bell
} from 'lucide-react';
import { supabase } from '../../services/supabaseClient';

const Layout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout, userRole, companyBranding } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const isRtl = document?.documentElement?.dir === 'rtl';
  const [notifCount, setNotifCount] = useState(0);
  const [showTopNotif, setShowTopNotif] = useState(false);
  const [topNotifItems, setTopNotifItems] = useState([]);

  useEffect(() => {
    const loadNotifications = async () => {
      try {
        if (!(userRole === 'admin' || userRole === 'hr')) return;
        const companyId = user?.profile?.company_id;
        if (!companyId) return;
        const [{ data: leaves }, { data: hrCases }] = await Promise.all([
          supabase
            .from('leaves')
            .select('id, created_at, reason, status')
            .eq('company_id', companyId)
            .eq('status', 'pending')
            .order('created_at', { ascending: false })
            .limit(10),
          supabase
            .from('hr_cases')
            .select('id, created_at, title, status, issue_mode')
            .eq('company_id', companyId)
            .eq('issue_mode', 'request')
            .in('status', ['open', 'pending'])
            .order('created_at', { ascending: false })
            .limit(10)
        ]);
        const leaveItems = (leaves || []).map((l) => ({ id: `leave-${l.id}`, type: 'leave', title: l.reason || 'Leave request', created_at: l.created_at }));
        const hrItems = (hrCases || []).map((h) => ({ id: `hr-${h.id}`, type: 'hr', title: h.title || 'HR request', created_at: h.created_at }));
        const merged = [...leaveItems, ...hrItems].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        setTopNotifItems(merged.slice(0, 20));
        setNotifCount(leaveItems.length + hrItems.length);
      } catch {
        setTopNotifItems([]);
        setNotifCount(0);
      }
    };
    loadNotifications();
  }, [user?.profile?.company_id, userRole]);

  const menuItems = [
    { path: '/dashboard', icon: LayoutDashboard, label: 'dashboard', roles: ['admin', 'hr', 'manager', 'employee'] },
    { path: '/employees', icon: Users, label: 'employees', roles: ['admin', 'hr', 'manager'] },
    { path: '/announcements', icon: Megaphone, label: 'announcements', roles: ['admin', 'hr', 'manager', 'employee'] },
    { path: '/attendance', icon: Clock, label: 'attendance', roles: ['admin', 'hr', 'manager', 'employee'] },
    { path: '/leaves', icon: Calendar, label: 'leaves', roles: ['admin', 'hr', 'manager', 'employee'] },
    { path: '/payroll', icon: DollarSign, label: 'payroll', roles: ['admin', 'hr'] },
    { path: '/reports', icon: FileText, label: 'reports', roles: ['admin', 'hr', 'manager'] },
    { path: '/users', icon: UserCog, label: 'users', roles: ['admin'] },
    { path: '/hr-actions', icon: ClipboardList, label: 'hr_actions', roles: ['admin', 'hr', 'manager'] },
    { path: '/settings', icon: Settings, label: 'settings', roles: ['admin', 'hr', 'manager', 'employee'] },
    { path: '/my-profile', icon: User, label: 'profile', roles: ['admin', 'hr', 'manager', 'employee'] },
  ];

  const filteredMenuItems = menuItems.filter(item => 
    item.roles.includes(userRole || 'employee')
  );

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Mobile Sidebar Toggle */}
      <button
        onClick={() => setSidebarOpen(!sidebarOpen)}
        className={`lg:hidden fixed top-4 z-50 p-2 bg-white rounded-lg shadow-md ${isRtl ? 'right-4' : 'left-4'}`}
      >
        {sidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Sidebar */}
      <aside
        className={`fixed top-0 z-40 w-64 h-screen border-r border-gray-200 transition-transform duration-300 transform ${
          isRtl
            ? `${sidebarOpen ? 'translate-x-0' : 'translate-x-full'} right-0 lg:translate-x-0`
            : `${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} left-0 lg:translate-x-0`
        }`}
        style={{ backgroundColor: 'var(--sidebar-bg)', color: 'var(--sidebar-text)' }}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center justify-center h-16 border-b border-gray-200">
            {companyBranding?.logo_url ? (
              <img src={companyBranding.logo_url} alt="Company logo" className="h-14 w-auto object-contain" />
            ) : (
              <>
                <div className="text-2xl font-bold text-sand">SAND-i</div>
                <div className="ml-2 text-xs text-gray-500">HR System</div>
              </>
            )}
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
            {filteredMenuItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={`sidebar-link ${isActive ? 'sidebar-link-active' : ''}`}
                >
                  <Icon className="w-5 h-5 mr-3" />
                  <span>{t(item.label)}</span>
                </Link>
              );
            })}
          </nav>

          {/* User Info & Logout */}
          <div className="p-4 border-t border-gray-200">
            <div className="flex items-center mb-4">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                {user?.email?.charAt(0).toUpperCase()}
              </div>
              <div className="ml-3 flex-1">
                <p className="text-sm font-medium text-gray-700 truncate">
                  {user?.email}
                </p>
                <p className="text-xs text-gray-500 capitalize">{t(userRole || 'employee')}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4 mr-2" />
              <span>{t('logout')}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className={`${isRtl ? 'lg:mr-64' : 'lg:ml-64'} min-h-screen`}>
        {/* Top Bar */}
        <div className="border-b border-gray-200 sticky top-0 z-30" style={{ backgroundColor: 'var(--header-bg)' }}>
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex-1">
              <h1 className="text-xl font-semibold" style={{ color: 'var(--header-text)' }}>
                {t(location.pathname.replace('/', '') || 'dashboard')}
              </h1>
            </div>
            <div className="flex items-center space-x-4">
              {(userRole === 'admin' || userRole === 'hr') && (
                <div className="relative">
                  <button
                    className="relative p-2 rounded-lg hover:bg-gray-100"
                    onClick={() => setShowTopNotif((v) => !v)}
                    title="Notifications"
                  >
                    <Bell className="w-5 h-5" style={{ color: 'var(--brand-primary)' }} />
                    {notifCount > 0 && (
                      <span className="absolute -top-1 -right-1 text-[10px] bg-red-500 text-white rounded-full px-1.5 py-0.5">
                        {notifCount}
                      </span>
                    )}
                  </button>
                  {showTopNotif && (
                    <div className={`absolute mt-2 w-80 bg-white border rounded-lg shadow-lg z-50 ${isRtl ? 'left-0' : 'right-0'}`}>
                      <div className="p-3 border-b text-sm font-semibold">Notifications</div>
                      <div className="max-h-72 overflow-y-auto">
                        {topNotifItems.length === 0 ? (
                          <div className="p-3 text-sm text-gray-500">No new requests.</div>
                        ) : topNotifItems.map((n) => (
                          <div key={n.id} className="p-3 border-b last:border-b-0">
                            <div className="text-xs uppercase text-gray-400">{n.type}</div>
                            <div className="text-sm">{n.title}</div>
                            <div className="text-xs text-gray-500">{new Date(n.created_at).toLocaleString()}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
              <LanguageSwitcher />
            </div>
          </div>
        </div>

        {/* Page Content */}
        <div className="p-6">
          {children}
        </div>
      </main>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black bg-opacity-50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
};

export default Layout;