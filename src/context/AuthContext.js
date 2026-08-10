import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import { supabase } from '../services/supabaseClient';
import toast from 'react-hot-toast';
import { getTenantSlugFromHostname } from '../services/tenantDomainService';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [companyBranding, setCompanyBranding] = useState(() => {
    try {
      const raw = localStorage.getItem('companyBrandingCache');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [tenantSlug, setTenantSlug] = useState(null);
  const lastProfileFetchAtRef = useRef(0);

  const tintHex = (hex, ratio = 0.9) => {
    const clean = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#f7f1e7';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const tr = Math.round(r + (255 - r) * ratio);
    const tg = Math.round(g + (255 - g) * ratio);
    const tb = Math.round(b + (255 - b) * ratio);
    return `rgb(${tr}, ${tg}, ${tb})`;
  };

  const applyBranding = (branding) => {
    const root = document.documentElement;
    const primary = branding?.primary_color || '#D4A574';
    const secondary = branding?.secondary_color || '#E8B887';
    const headerBg = branding?.header_bg_color || '#FFFFFF';
    const headerText = branding?.header_text_color || '#1F2937';
    const sidebarBg = branding?.sidebar_bg_color || '#FFFFFF';
    const sidebarText = branding?.sidebar_text_color || '#374151';
    root.style.setProperty('--brand-primary', primary);
    root.style.setProperty('--brand-secondary', secondary);
    root.style.setProperty('--app-bg', tintHex(primary, 0.9));
    root.style.setProperty('--header-bg', headerBg);
    root.style.setProperty('--header-text', headerText);
    root.style.setProperty('--sidebar-bg', sidebarBg);
    root.style.setProperty('--sidebar-text', sidebarText);
  };

  useEffect(() => {
    applyBranding(companyBranding || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchCompanyBranding = async (companyId) => {
    if (!companyId) return null;
    try {
      const { data } = await supabase
        .from('company_settings')
        .select('*')
        .eq('company_id', companyId)
        .maybeSingle();
      setCompanyBranding(data || null);
      localStorage.setItem('companyBrandingCache', JSON.stringify(data || null));
      applyBranding(data || null);
      return data || null;
    } catch {
      setCompanyBranding(null);
      localStorage.removeItem('companyBrandingCache');
      applyBranding(null);
      return null;
    }
  };

  const enforceTenantDomainMatch = (branding) => {
    const detectedSlug = getTenantSlugFromHostname();
    setTenantSlug(detectedSlug);
    if (!detectedSlug) return true;

    const enforce = String(process.env.REACT_APP_ENFORCE_SUBDOMAIN_TENANT || '').toLowerCase() === 'true';
    if (!enforce) return true;

    const configured = (branding?.company_domain || '').toLowerCase().trim();
    if (!configured || configured === detectedSlug) return true;

    return false;
  };

  const fetchProfileWithTimeout = async (userId, timeoutMs = 6000) => {
    const profilePromise = supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    const timeoutPromise = new Promise((_, reject) => {
      const id = setTimeout(() => {
        clearTimeout(id);
        reject(new Error('Profile fetch timed out'));
      }, timeoutMs);
    });

    const { data: profile, error } = await Promise.race([profilePromise, timeoutPromise]);
    if (error) throw error;
    return profile || null;
  };

  const ensureEmployeeLinkAndAvatar = async (profile, authUserId) => {
    try {
      if (!profile?.company_id || !authUserId) return profile;
      let linkedEmployee = null;
      const { data: byUser } = await supabase
        .from('employees')
        .select('id, user_id, photo_url, photo_bucket, photo_path, email')
        .eq('company_id', profile.company_id)
        .eq('user_id', authUserId)
        .maybeSingle();
      linkedEmployee = byUser || null;
      if (!linkedEmployee && profile.email) {
        const { data: byEmail } = await supabase
          .from('employees')
          .select('id, user_id, photo_url, photo_bucket, photo_path, email')
          .eq('company_id', profile.company_id)
          .eq('email', profile.email)
          .maybeSingle();
        linkedEmployee = byEmail || null;
      }

      if (!linkedEmployee) return profile;

      if (!linkedEmployee.user_id) {
        await supabase.from('employees').update({ user_id: authUserId }).eq('id', linkedEmployee.id);
      }

      if (!profile.avatar_url && linkedEmployee.photo_url) {
        await supabase
          .from('profiles')
          .update({
            avatar_url: linkedEmployee.photo_url,
            avatar_bucket: linkedEmployee.photo_bucket || null,
            avatar_path: linkedEmployee.photo_path || null
          })
          .eq('id', authUserId);
        return {
          ...profile,
          avatar_url: linkedEmployee.photo_url,
          avatar_bucket: linkedEmployee.photo_bucket || null,
          avatar_path: linkedEmployee.photo_path || null
        };
      }
      return profile;
    } catch {
      return profile;
    }
  };

  const getCurrentUser = async () => {
    try {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) return null;
      
      let profile = null;
      try {
        profile = await fetchProfileWithTimeout(user.id);
        profile = await ensureEmployeeLinkAndAvatar(profile, user.id);
      } catch (e) {
        console.warn('Profile fetch failed:', e?.message || e);
      }
      
      return { ...user, profile };
    } catch (error) {
      console.error('Get user error:', error);
      return null;
    }
  };

  const setUserFromSessionUser = (
    sessionUser,
    { preserveProfile = true, silentProfileRefresh = false } = {}
  ) => {
    // When the tab regains focus, Supabase may emit auth events (e.g. token refresh).
    // Do NOT wipe profile/role in that case; it causes the whole app to refetch and
    // looks like a full page reload.
    let hadProfile = false;
    setUser((prev) => {
      const sameUser = prev?.id && prev.id === sessionUser.id;
      hadProfile = !!(sameUser && prev?.profile);
      const nextProfile = preserveProfile && sameUser ? prev.profile : null;
      return { ...(sameUser ? prev : {}), ...sessionUser, profile: nextProfile };
    });

    // Keep role if we kept the profile and we're on the same user
    if (preserveProfile && user?.id === sessionUser.id && user?.profile?.role) {
      setUserRole(user.profile.role);
    } else if (!preserveProfile) {
      setUserRole(null);
    }

    // For token refresh / focus events we do a silent refresh without showing loading UI.
    if (!silentProfileRefresh) {
      setProfileLoading(true);
    }

    // Avoid hammering profile fetch on every focus; refresh at most once per 5 minutes
    const now = Date.now();
    const shouldRefetch =
      !hadProfile ||
      !preserveProfile ||
      now - lastProfileFetchAtRef.current > 5 * 60 * 1000;
    if (!shouldRefetch) {
      if (!silentProfileRefresh) setProfileLoading(false);
      return;
    }
    lastProfileFetchAtRef.current = now;

    // Fetch profile in the background (do not block UI on this).
    fetchProfileWithTimeout(sessionUser.id)
      .then(async (rawProfile) => {
        const profile = await ensureEmployeeLinkAndAvatar(rawProfile, sessionUser.id);
        // Block deactivated accounts from accessing the system.
        if (profile && profile.is_active === false) {
          toast.error('Your account is deactivated. Please contact your administrator.');
          supabase.auth.signOut();
          setUser(null);
          setUserRole(null);
          setProfileLoading(false);
          return;
        }
        setUser((prev) => {
          if (!prev || prev.id !== sessionUser.id) return prev;
          return { ...prev, profile };
        });
        setUserRole(profile?.role || null);
        fetchCompanyBranding(profile?.company_id).then(async (branding) => {
          if (!enforceTenantDomainMatch(branding)) {
            toast.error('This account is not allowed on this company domain.');
            await supabase.auth.signOut();
            setUser(null);
            setUserRole(null);
          }
        });
        setProfileLoading(false);
      })
      .catch((e) => {
        console.warn('Profile background fetch failed:', e?.message || e);
        setProfileLoading(false);
      });
  };

  useEffect(() => {
    // Initial session check
    const initAuth = async () => {
      setLoading(true);
      const userData = await getCurrentUser();
      setUser(userData);
      setUserRole(userData?.profile?.role || null);
      const branding = await fetchCompanyBranding(userData?.profile?.company_id);
      if (!enforceTenantDomainMatch(branding)) {
        await supabase.auth.signOut();
        setUser(null);
        setUserRole(null);
      }
      setProfileLoading(false);
      setLoading(false);
    };
    
    initAuth();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('Auth event:', event);
        if (event === 'SIGNED_IN' && session?.user) {
          setUserFromSessionUser(session.user, { preserveProfile: true, silentProfileRefresh: false });
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          setUserRole(null);
          setCompanyBranding(null);
          applyBranding(null);
          setProfileLoading(false);
        } else if (event === 'TOKEN_REFRESHED' && session?.user) {
          // Keep existing profile/role; just refresh the session user fields.
          setUserFromSessionUser(session.user, { preserveProfile: true, silentProfileRefresh: true });
        } else if (event === 'USER_UPDATED') {
          if (session?.user) {
            setUserFromSessionUser(session.user, { preserveProfile: true, silentProfileRefresh: true });
          } else {
            const userData = await getCurrentUser();
            setUser(userData);
            setUserRole(userData?.profile?.role || null);
            setProfileLoading(false);
          }
        }
        setLoading(false);
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email, password) => {
    try {
      setLoading(true);
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      
      if (error) throw error;

      // Set the user immediately so the UI never hangs on profile fetch.
      if (data?.user) {
        setUserFromSessionUser(data.user);
      }

      toast.success('Login successful!');
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    try {
      setLoading(true);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/dashboard`
        }
      });
      
      if (error) throw error;
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const register = async (email, password, fullName, companyName) => {
    try {
      setLoading(true);
      
      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName }
        }
      });

      if (signUpError) throw signUpError;
      if (!authData.user) throw new Error('Signup failed');

      const { data: company, error: companyError } = await supabase
        .from('companies')
        .insert([{ name: companyName, created_by: authData.user.id }])
        .select()
        .single();

      if (companyError) throw companyError;

      const { error: profileError } = await supabase
        .from('profiles')
        .insert([{
          id: authData.user.id,
          company_id: company.id,
          full_name: fullName,
          role: 'admin',
          email: email,
          is_active: true
        }]);

      if (profileError) throw profileError;

      await supabase.auth.signOut();
      toast.success('Registration successful! Please login.');
      return true;
    } catch (error) {
      toast.error(error.message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      setLoading(true);
      await supabase.auth.signOut();
      setUser(null);
      setUserRole(null);
      toast.success('Logged out successfully');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const value = {
    user,
    userRole,
    loading,
    profileLoading,
    companyBranding,
    tenantSlug,
    refreshCompanyBranding: () => fetchCompanyBranding(user?.profile?.company_id),
    login,
    loginWithGoogle,
    register,
    logout,
    isAdmin: userRole === 'admin',
    isHR: userRole === 'admin' || userRole === 'hr',
    isManager: userRole === 'admin' || userRole === 'hr' || userRole === 'manager',
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};