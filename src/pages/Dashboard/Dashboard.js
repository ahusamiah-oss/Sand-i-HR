import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../services/supabaseClient';
import { Calendar, Users, Clock, CheckCircle, AlertCircle, Megaphone, Bell } from 'lucide-react';
import toast from 'react-hot-toast';
import { getApplicableWorkLocation } from '../../services/locationService';
import { useNavigate } from 'react-router-dom';

const Dashboard = () => {
  const { user, userRole, loading: authLoading, companyBranding } = useAuth();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [stats, setStats] = useState({
    totalEmployees: 0,
    presentToday: 0,
    pendingLeaves: 0,
    activeAnnouncements: 0
  });
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [locationPolicy, setLocationPolicy] = useState(null);
  const lastFetchRef = useRef({ companyId: null, at: 0 });
  const [heroIndex, setHeroIndex] = useState(0);
  const [hrNotifications, setHrNotifications] = useState([]);
  const [showNotif, setShowNotif] = useState(false);

  useEffect(() => {
    const companyId = user?.profile?.company_id || null;
    if (user && user.profile && companyId) {
      // Avoid re-fetching on tab focus/token refresh (user object changes).
      const now = Date.now();
      const shouldRefetch =
        lastFetchRef.current.companyId !== companyId ||
        now - lastFetchRef.current.at > 5 * 60 * 1000;
      if (shouldRefetch) {
        lastFetchRef.current = { companyId, at: now };
        fetchDashboardData(companyId);
        fetchLocationPolicy(companyId);
        fetchHrNotifications(companyId);
      }
    } else if (user && !user.profile) {
      console.log('User has no profile yet');
      setLoading(false);
    }
  }, [user?.id, user?.profile?.company_id]);

  const fetchLocationPolicy = async (companyId) => {
    try {
      // Find department from employee record (if any) to apply department policy
      const { data: emp } = await supabase
        .from('employees')
        .select('department_id')
        .eq('user_id', user?.id)
        .maybeSingle();

      const policy = await getApplicableWorkLocation({
        companyId,
        userId: user?.id,
        departmentId: emp?.department_id || null
      });
      setLocationPolicy(policy);
    } catch (e) {
      // Fail-open (don't break dashboard)
      setLocationPolicy(null);
    }
  };

  const fetchDashboardData = async (companyId) => {
    try {
      setLoading(true);
      
      console.log('Fetching data for company:', companyId);
      
      // Fetch total employees
      const { count: employeesCount, error: empError } = await supabase
        .from('employees')
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId);
      
      if (empError) console.error('Employees fetch error:', empError);

      // Fetch today's attendance
      const today = new Date().toISOString().split('T')[0];
      const { count: attendanceCount, error: attError } = await supabase
        .from('attendance')
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .eq('date', today);
      
      if (attError) console.error('Attendance fetch error:', attError);

      // Fetch pending leaves
      const { count: leavesCount, error: leavesError } = await supabase
        .from('leaves')
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .eq('status', 'pending');
      
      if (leavesError) console.error('Leaves fetch error:', leavesError);

      // Fetch active announcements
      const { data: announcementsData, error: annError } = await supabase
        .from('announcements')
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .lte('start_date', today)
        .gte('end_date', today)
        .order('priority', { ascending: false })
        .limit(5);
      
      if (annError) console.error('Announcements fetch error:', annError);

      setStats({
        totalEmployees: employeesCount || 0,
        presentToday: attendanceCount || 0,
        pendingLeaves: leavesCount || 0,
        activeAnnouncements: announcementsData?.length || 0
      });
      // If images are stored as storage path, create signed URLs for display.
      const withImages = await Promise.all(
        (announcementsData || []).map(async (a) => {
          if (a.image_bucket && a.image_path) {
            const { data: signed } = await supabase.storage
              .from(a.image_bucket)
              .createSignedUrl(a.image_path, 60 * 60);
            return { ...a, image_url: signed?.signedUrl || a.image_url };
          }
          return a;
        })
      );
      setAnnouncements(withImages);
      setHeroIndex(0);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      toast.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const fetchHrNotifications = async (companyId) => {
    try {
      let query = supabase
        .from('hr_cases')
        .select('id, title, request_type, status, issue_mode, created_at, target_profile_id, requester_id, employee_response')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false })
        .limit(20);

      if (userRole === 'manager') {
        query = query.eq('requester_id', user.id);
      } else if (userRole === 'employee') {
        query = query.eq('target_profile_id', user.id).eq('issue_mode', 'issued');
      } else if (userRole === 'hr' || userRole === 'admin') {
        query = query.eq('issue_mode', 'request').in('status', ['open', 'pending']);
      }

      const { data } = await query;
      setHrNotifications(data || []);
    } catch {
      setHrNotifications([]);
    }
  };

  const respondToHrAction = async (item, response) => {
    try {
      const comment = window.prompt('Add comment (optional)') || '';
      const { error } = await supabase
        .from('hr_cases')
        .update({
          employee_response: response,
          employee_response_comment: comment || null,
          employee_response_at: new Date().toISOString()
        })
        .eq('id', item.id);
      if (error) throw error;
      fetchHrNotifications(user?.profile?.company_id);
    } catch (e) {
      toast.error(e?.message || 'Failed to submit response');
    }
  };

  const heroAnnouncements = useMemo(() => {
    // prioritize announcements with images
    const withImg = announcements.filter((a) => !!a.image_url);
    return withImg.length ? withImg : announcements;
  }, [announcements]);
  const isArabic = (i18n.resolvedLanguage || i18n.language || 'en').startsWith('ar');

  useEffect(() => {
    if (!heroAnnouncements.length) return;
    const id = setInterval(() => {
      setHeroIndex((i) => (i + 1) % heroAnnouncements.length);
    }, 5000);
    return () => clearInterval(id);
  }, [heroAnnouncements.length]);

  if (authLoading || loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sand"></div>
      </div>
    );
  }

  if (!user || !user.profile) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center card">
          <AlertCircle className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-navy mb-2">{t('dashboard.profile_not_found')}</h2>
          <p className="text-gray-600 mb-4">
            {t('dashboard.profile_not_ready')}
          </p>
          <button 
            onClick={() => window.location.reload()}
            className="btn-primary"
          >
            {t('dashboard.refresh_page')}
          </button>
        </div>
      </div>
    );
  }

  const statCards = [
    { title: t('dashboard.total_employees'), value: stats.totalEmployees, icon: Users },
    { title: t('dashboard.present_today'), value: stats.presentToday, icon: Clock },
    { title: t('dashboard.pending_leaves'), value: stats.pendingLeaves, icon: Calendar },
    { title: t('dashboard.active_announcements'), value: stats.activeAnnouncements, icon: Megaphone },
  ];

  const getPriorityColor = (priority) => {
    switch (priority) {
      case 'high': return 'text-red-600 bg-red-100';
      case 'medium': return 'text-yellow-600 bg-yellow-100';
      case 'low': return 'text-green-600 bg-green-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Announcements (top) */}
      {heroAnnouncements.length > 0 && (
        <div className="card p-0 overflow-hidden">
          <div
            className="relative cursor-pointer"
            onClick={() => navigate('/announcements')}
            title={t('dashboard.view_announcements', 'View announcements')}
          >
            {heroAnnouncements[heroIndex]?.image_url ? (
              <img
                src={heroAnnouncements[heroIndex].image_url}
                alt={isArabic ? (heroAnnouncements[heroIndex].title_ar || heroAnnouncements[heroIndex].title_en) : heroAnnouncements[heroIndex].title_en}
                className="w-full h-64 object-cover"
              />
            ) : (
              <div className="w-full h-64 bg-gradient-to-r from-sand to-sunset flex items-center justify-center text-white">
                <div className="text-center px-6">
                  <div className="text-sm font-semibold opacity-90 mb-2">{t('dashboard.hero_announcement', 'Hero Announcement')}</div>
                  <div className="text-2xl font-bold">
                    {isArabic
                      ? (heroAnnouncements[heroIndex]?.title_ar || heroAnnouncements[heroIndex]?.title_en)
                      : heroAnnouncements[heroIndex]?.title_en}
                  </div>
                </div>
              </div>
            )}
            <div className="absolute inset-0 bg-black/30" />
            <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs px-2 py-1 rounded-full bg-white/20">
                  {heroAnnouncements[heroIndex]?.priority?.toUpperCase?.() || 'INFO'}
                </span>
                <span className="text-xs opacity-90">
                  {heroAnnouncements[heroIndex]?.start_date} - {heroAnnouncements[heroIndex]?.end_date}
                </span>
              </div>
              <div className="text-xl font-bold">
                {isArabic
                  ? (heroAnnouncements[heroIndex]?.title_ar || heroAnnouncements[heroIndex]?.title_en)
                  : heroAnnouncements[heroIndex]?.title_en}
              </div>
              <div className="text-sm opacity-90 line-clamp-2">
                {isArabic
                  ? (heroAnnouncements[heroIndex]?.description_ar || heroAnnouncements[heroIndex]?.description_en)
                  : heroAnnouncements[heroIndex]?.description_en}
              </div>
            </div>
            {heroAnnouncements.length > 1 && (
              <div className="absolute top-3 right-3 flex gap-1">
                {heroAnnouncements.map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-2 w-2 rounded-full ${idx === heroIndex ? 'bg-white' : 'bg-white/40'}`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Welcome Section */}
      <div className="bg-gradient-to-r from-sand to-sunset rounded-xl p-6 text-white">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            {companyBranding?.logo_url && (
              <img src={companyBranding.logo_url} alt="Company logo" className="h-10 mb-3 object-contain" />
            )}
            <h1 className="text-2xl font-bold mb-2 break-words" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.25)' }}>
              {t('dashboard.welcome_back_user', { user: user?.profile?.full_name || user?.email?.split('@')[0], defaultValue: `Welcome back, ${user?.profile?.full_name || user?.email?.split('@')[0]}!` })}
            </h1>
            <p className="opacity-90 break-words" style={{ textShadow: '0 1px 1px rgba(0,0,0,0.2)' }}>
              {t('dashboard.welcome_company', { company: companyBranding?.company_name || t('dashboard.your_company', 'Your Company') })}
            </p>
          </div>
          <button
            className="relative p-2 rounded-lg bg-white/20 hover:bg-white/30"
            onClick={() => setShowNotif((v) => !v)}
            title={t('dashboard.notifications', 'Notifications')}
          >
            <Bell className="w-5 h-5" />
            {hrNotifications.length > 0 && (
              <span className="absolute -top-2 -right-2 text-xs bg-red-500 text-white rounded-full px-1.5 py-0.5">
                {hrNotifications.length}
              </span>
            )}
          </button>
        </div>
        {showNotif && (
          <div className="mt-4 bg-white/15 rounded-lg p-3">
            {hrNotifications.length === 0 ? (
              <p className="text-sm opacity-90">{t('dashboard.no_new_notifications', 'No new notifications.')}</p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {hrNotifications.map((n) => (
                  <div key={n.id} className="bg-white/20 rounded p-2 text-sm">
                    <div className="font-semibold">{n.title || n.request_type}</div>
                    <div className="opacity-90 text-xs">{n.status} • {new Date(n.created_at).toLocaleString()}</div>
                    {userRole === 'employee' && !n.employee_response && (
                      <div className="mt-2 flex gap-2">
                        <button
                          className="px-2 py-1 text-xs rounded bg-green-600"
                          onClick={() => respondToHrAction(n, 'received')}
                        >{t('dashboard.received', 'Received')}</button>
                        <button
                          className="px-2 py-1 text-xs rounded bg-red-600"
                          onClick={() => respondToHrAction(n, 'rejected')}
                        >{t('dashboard.reject', 'Reject')}</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Location policy banner */}
      {locationPolicy && (
        <div className="card border border-sand/30 bg-sand-light/20">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-navy">{t('dashboard.location_checkin_enabled')}</p>
              <p className="text-sm text-gray-700 mt-1">
                {t('dashboard.location_checkin_text_1')} <strong>{locationPolicy.radius_meters}m</strong> {t('dashboard.location_checkin_text_2')}{' '}
                <strong>{locationPolicy.name}</strong>.
              </p>
            </div>
            <div className="text-xs text-gray-500">
              {t('dashboard.assigned_by')} {locationPolicy.user_id ? t('dashboard.user') : locationPolicy.department_id ? t('dashboard.department') : t('dashboard.company')}
            </div>
          </div>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <div key={index} className="card flex items-center justify-between">
              <div>
                <p className="text-gray-500 text-sm mb-1">{stat.title}</p>
                <p className="text-3xl font-bold text-navy">{stat.value}</p>
              </div>
              <div className="p-3 rounded-full" style={{ backgroundColor: 'var(--brand-primary)' }}>
                <Icon className="w-6 h-6 text-white" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Hero Announcements Section */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-navy flex items-center">
            <Megaphone className="w-5 h-5 mr-2 text-sand" />
            {t('dashboard.hero_announcements')}
          </h2>
          <button className="text-sm text-sand hover:text-sunset">
            {t('dashboard.view_all')}
          </button>
        </div>

        {announcements.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <AlertCircle className="w-12 h-12 mx-auto mb-2 opacity-50" />
            <p>{t('dashboard.no_active_announcements')}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {announcements.map((announcement) => (
              <div key={announcement.id} className="border border-gray-100 rounded-lg p-4 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center mb-2">
                      <span className={`text-xs px-2 py-1 rounded-full ${getPriorityColor(announcement.priority)}`}>
                        {announcement.priority.charAt(0).toUpperCase() + announcement.priority.slice(1)} Priority
                      </span>
                    </div>
                    <h3 className="font-semibold text-navy mb-1">
                      {isArabic ? (announcement.title_ar || announcement.title_en) : announcement.title_en}
                    </h3>
                    <p className="text-gray-600 text-sm">
                      {isArabic ? (announcement.description_ar || announcement.description_en) : announcement.description_en}
                    </p>
                    <div className="flex items-center mt-2 text-xs text-gray-400">
                      <Calendar className="w-3 h-3 mr-1" />
                      <span>{announcement.start_date} - {announcement.end_date}</span>
                    </div>
                  </div>
                  <CheckCircle className="w-5 h-5 text-green-500" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;