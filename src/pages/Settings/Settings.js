import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Settings as SettingsIcon, Building, Globe, Bell, Shield, Lock, MapPin, Plus, X, Image, Calendar } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { parseLatLngFromGoogleMapsUrl } from '../../services/locationService';

const Settings = () => {
  const { t, i18n } = useTranslation();
  const { user, isAdmin, isHR, companyBranding, refreshCompanyBranding } = useAuth();
  const [loading, setLoading] = useState(false);
  const [companySettings, setCompanySettings] = useState({
    companyName: 'My Company',
    language: 'en',
    notifications: true,
    twoFactor: false
  });

  const [passwordForm, setPasswordForm] = useState({
    newPassword: '',
    confirmPassword: ''
  });

  // Work locations (admin/hr)
  const [locations, setLocations] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [brandingForm, setBrandingForm] = useState({
    company_name: '',
    company_domain: '',
    logo_url: '',
    logo_bucket: '',
    logo_path: '',
    primary_color: '#D4A574',
    secondary_color: '#E8B887',
    header_bg_color: '#FFFFFF',
    header_text_color: '#1F2937',
    sidebar_bg_color: '#FFFFFF',
    sidebar_text_color: '#374151',
    hr_signature_url: '',
    hr_signature_bucket: '',
    hr_signature_path: '',
    company_stamp_url: '',
    company_stamp_bucket: '',
    company_stamp_path: ''
  });
  const [locationForm, setLocationForm] = useState({
    name: '',
    radius_meters: 500,
    latitude: '',
    longitude: '',
    maps_url: '',
    is_default: false,
    department_id: '',
    user_id: ''
  });
  const [leavePolicy, setLeavePolicy] = useState({
    annual_days: 21,
    sick_days: 14,
    monthly_hours: 8
  });

  const handlePasswordUpdate = async (e) => {
    e.preventDefault();
    if (loading) return;

    if (!passwordForm.newPassword || passwordForm.newPassword.length < 6) {
      toast.error(t('my_profile.password_rule', 'Password must be at least 6 characters'));
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error(t('users.passwords_no_match', 'Passwords do not match'));
      return;
    }

    try {
      setLoading(true);
      const { error } = await supabase.auth.updateUser({ password: passwordForm.newPassword });
      if (error) throw error;
      toast.success(t('users.password_updated', 'Password updated successfully'));
      setPasswordForm({ newPassword: '', confirmPassword: '' });
    } catch (error) {
      toast.error(error?.message || t('settings.password_update_failed', 'Failed to update password'));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    // Update language
    i18n.changeLanguage(companySettings.language);
    localStorage.setItem('language', companySettings.language);
    
    setTimeout(() => {
      toast.success(t('settings.saved', 'Settings saved successfully'));
      setLoading(false);
    }, 1000);
  };

  useEffect(() => {
    if (isAdmin || isHR) {
      fetchLocations();
      fetchDepartments();
      fetchProfiles();
      loadBranding();
      loadLeavePolicy();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, isHR]);

  const loadBranding = async () => {
    const companyId = user?.profile?.company_id;
    if (!companyId) return;
    try {
      const { data } = await supabase
        .from('company_settings')
        .select('*')
        .eq('company_id', companyId)
        .maybeSingle();
      setBrandingForm({
        company_name: data?.company_name || '',
        company_domain: data?.company_domain || '',
        logo_url: data?.logo_url || '',
        logo_bucket: data?.logo_bucket || '',
        logo_path: data?.logo_path || '',
        primary_color: data?.primary_color || '#D4A574',
        secondary_color: data?.secondary_color || '#E8B887',
        header_bg_color: data?.header_bg_color || '#FFFFFF',
        header_text_color: data?.header_text_color || '#1F2937',
        sidebar_bg_color: data?.sidebar_bg_color || '#FFFFFF',
        sidebar_text_color: data?.sidebar_text_color || '#374151',
        hr_signature_url: data?.hr_signature_url || '',
        hr_signature_bucket: data?.hr_signature_bucket || '',
        hr_signature_path: data?.hr_signature_path || '',
        company_stamp_url: data?.company_stamp_url || '',
        company_stamp_bucket: data?.company_stamp_bucket || '',
        company_stamp_path: data?.company_stamp_path || ''
      });
    } catch {
      // ignore
    }
  };

  const extractColorsFromFile = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new window.Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 32;
            canvas.height = 32;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, 32, 32);
            const data = ctx.getImageData(0, 0, 32, 32).data;
            let r = 0, g = 0, b = 0, c = 0;
            for (let i = 0; i < data.length; i += 4) {
              const alpha = data[i + 3];
              if (alpha < 30) continue;
              r += data[i]; g += data[i + 1]; b += data[i + 2]; c += 1;
            }
            if (!c) return resolve({ primary: '#D4A574', secondary: '#E8B887' });
            r = Math.round(r / c); g = Math.round(g / c); b = Math.round(b / c);
            const primary = `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
            const sr = Math.min(255, Math.round(r * 1.12));
            const sg = Math.min(255, Math.round(g * 1.12));
            const sb = Math.min(255, Math.round(b * 1.12));
            const secondary = `#${[sr, sg, sb].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
            resolve({ primary, secondary });
          } catch (e) {
            reject(e);
          }
        };
        img.onerror = reject;
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const uploadCompanyLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const companyId = user?.profile?.company_id;
      const bucket = process.env.REACT_APP_COMPANY_ASSETS_BUCKET || 'company-assets';
      const ext = file.name.split('.').pop();
      const path = `${companyId}/branding/logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false });
      if (error) throw error;
      const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60 * 24 * 30);
      const colors = await extractColorsFromFile(file);
      setBrandingForm((p) => ({
        ...p,
        logo_url: data?.signedUrl || '',
        logo_bucket: bucket,
        logo_path: path,
        primary_color: colors.primary,
        secondary_color: colors.secondary
      }));
      toast.success(t('settings.logo_uploaded', 'Logo uploaded and colors extracted'));
    } catch (err) {
      toast.error(err?.message || t('settings.logo_upload_failed', 'Failed to upload logo'));
    }
  };

  const uploadBrandAsset = async (file, kind) => {
    if (!file) return;
    try {
      const companyId = user?.profile?.company_id;
      const bucket = process.env.REACT_APP_COMPANY_ASSETS_BUCKET || 'company-assets';
      const ext = file.name.split('.').pop();
      const path = `${companyId}/branding/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false });
      if (error) throw error;
      const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60 * 24 * 30);
      if (kind === 'hr-signature') {
        setBrandingForm((p) => ({
          ...p,
          hr_signature_url: data?.signedUrl || '',
          hr_signature_bucket: bucket,
          hr_signature_path: path
        }));
      } else if (kind === 'company-stamp') {
        setBrandingForm((p) => ({
          ...p,
          company_stamp_url: data?.signedUrl || '',
          company_stamp_bucket: bucket,
          company_stamp_path: path
        }));
      }
      toast.success(t('settings.asset_uploaded', 'Asset uploaded'));
    } catch (e) {
      toast.error(e?.message || t('settings.asset_upload_failed', 'Failed to upload asset'));
    }
  };

  const saveBranding = async () => {
    try {
      const companyId = user?.profile?.company_id;
      const normalizedDomain = (brandingForm.company_domain || '').trim().toLowerCase();
      const payload = {
        ...brandingForm,
        company_id: companyId,
        company_domain: normalizedDomain || null
      };
      const { error } = await supabase
        .from('company_settings')
        .upsert(payload, { onConflict: 'company_id' });
      if (error) throw error;
      toast.success(t('settings.branding_saved', 'Company branding saved'));
      await refreshCompanyBranding();
    } catch (e) {
      toast.error(e?.message || t('settings.branding_save_failed', 'Failed to save branding'));
    }
  };

  const loadLeavePolicy = async () => {
    try {
      const companyId = user?.profile?.company_id;
      if (!companyId) return;
      const { data } = await supabase
        .from('company_leave_policies')
        .select('*')
        .eq('company_id', companyId)
        .maybeSingle();
      if (data) {
        setLeavePolicy({
          annual_days: data.annual_days ?? 21,
          sick_days: data.sick_days ?? 14,
          monthly_hours: data.monthly_hours ?? 8
        });
      }
    } catch {
      // ignore
    }
  };

  const saveLeavePolicy = async () => {
    try {
      const companyId = user?.profile?.company_id;
      if (!companyId) throw new Error('Missing company');
      const payload = {
        company_id: companyId,
        annual_days: Number(leavePolicy.annual_days || 0),
        sick_days: Number(leavePolicy.sick_days || 0),
        monthly_hours: Number(leavePolicy.monthly_hours || 0)
      };
      const { error } = await supabase
        .from('company_leave_policies')
        .upsert(payload, { onConflict: 'company_id' });
      if (error) throw error;
      toast.success(t('settings.leave_policy_saved', 'Leave policy saved'));
    } catch (e) {
      toast.error(e?.message || t('settings.leave_policy_save_failed', 'Failed to save leave policy'));
    }
  };

  const fetchLocations = async () => {
    try {
      const companyId = user?.profile?.company_id;
      const { data, error } = await supabase
        .from('work_locations')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setLocations(data || []);
    } catch (e) {
      toast.error(e?.message || t('settings.load_locations_failed', 'Failed to load locations'));
    }
  };

  const fetchDepartments = async () => {
    try {
      const companyId = user?.profile?.company_id;
      const { data, error } = await supabase
        .from('departments')
        .select('id, name_en')
        .eq('company_id', companyId)
        .order('name_en');
      if (error) throw error;
      setDepartments(data || []);
    } catch {
      // ignore
    }
  };

  const fetchProfiles = async () => {
    try {
      const companyId = user?.profile?.company_id;
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, role')
        .eq('company_id', companyId)
        .order('full_name');
      if (error) throw error;
      setProfiles(data || []);
    } catch {
      // ignore
    }
  };

  const openLocationModal = () => {
    setLocationForm({
      name: '',
      radius_meters: 500,
      latitude: '',
      longitude: '',
      maps_url: '',
      is_default: false,
      department_id: '',
      user_id: ''
    });
    setShowLocationModal(true);
  };

  const createLocation = async () => {
    try {
      const companyId = user?.profile?.company_id;
      if (!companyId) throw new Error('Missing company');

      let lat = Number(locationForm.latitude);
      let lng = Number(locationForm.longitude);
      if ((!lat || !lng) && locationForm.maps_url) {
        const parsed = parseLatLngFromGoogleMapsUrl(locationForm.maps_url);
        if (parsed) {
          lat = parsed.lat;
          lng = parsed.lng;
        }
      }

      if (!locationForm.name.trim()) throw new Error(t('settings.location_name_required', 'Name is required'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error(t('settings.lat_lng_required', 'Latitude/Longitude are required'));
      if (!locationForm.radius_meters || Number(locationForm.radius_meters) < 50) throw new Error(t('settings.radius_required', 'Radius must be >= 50m'));

      const { error } = await supabase.from('work_locations').insert([
        {
          company_id: companyId,
          name: locationForm.name.trim(),
          latitude: lat,
          longitude: lng,
          radius_meters: Number(locationForm.radius_meters),
          is_default: !!locationForm.is_default,
          department_id: locationForm.department_id || null,
          user_id: locationForm.user_id || null,
          is_active: true
        }
      ]);
      if (error) throw error;

      toast.success(t('settings.location_saved', 'Location saved'));
      setShowLocationModal(false);
      fetchLocations();
    } catch (e) {
      toast.error(e?.message || t('settings.location_save_failed', 'Failed to save location'));
    }
  };

  const toggleLocationActive = async (loc) => {
    try {
      const { error } = await supabase
        .from('work_locations')
        .update({ is_active: !loc.is_active })
        .eq('id', loc.id);
      if (error) throw error;
      fetchLocations();
    } catch (e) {
      toast.error(e?.message || t('settings.location_update_failed', 'Failed to update location'));
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-navy flex items-center">
        <SettingsIcon className="w-6 h-6 mr-2 text-sand" />
        {t('settings', 'Settings')}
      </h1>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Company Settings */}
        <div className="card">
          <h2 className="text-lg font-semibold text-navy mb-4 flex items-center">
            <Building className="w-5 h-5 mr-2 text-sand" />
            {t('company_settings', 'Company Settings')}
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('company_name', 'Company Name')}
              </label>
              <input
                type="text"
                value={companySettings.companyName}
                onChange={(e) => setCompanySettings({...companySettings, companyName: e.target.value})}
                className="input-field"
              />
            </div>
          </div>
        </div>

        {(isAdmin || isHR) && (
          <div className="card">
            <h2 className="text-lg font-semibold text-navy mb-4 flex items-center">
              <Image className="w-5 h-5 mr-2 text-sand" />
              {t('settings.company_branding', 'Company Branding')}
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t('settings.company_display_name', 'Company Display Name')}</label>
                <input
                  className="input-field"
                  value={brandingForm.company_name}
                  onChange={(e) => setBrandingForm({ ...brandingForm, company_name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('settings.company_domain_optional', 'Company Domain (optional)')}</label>
                <input
                  className="input-field"
                  placeholder="my-company"
                  value={brandingForm.company_domain}
                  onChange={(e) =>
                    setBrandingForm({
                      ...brandingForm,
                      company_domain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')
                    })
                  }
                />
                <p className="text-xs text-gray-500 mt-1">
                  Preview: https://{brandingForm.company_domain || 'your-company'}.your-hr-domain.com
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('company_logo', 'Company Logo')}</label>
                <input type="file" accept="image/*" onChange={uploadCompanyLogo} />
                {brandingForm.logo_url && (
                  <img src={brandingForm.logo_url} alt="logo" className="mt-2 h-24 object-contain" />
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">{t('settings.hr_signature_image', 'HR Signature (image)')}</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => uploadBrandAsset(e.target.files?.[0], 'hr-signature')}
                  />
                  {brandingForm.hr_signature_url && (
                    <img src={brandingForm.hr_signature_url} alt="HR signature" className="mt-2 h-14 object-contain" />
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('settings.company_stamp_image', 'Company Stamp (image)')}</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => uploadBrandAsset(e.target.files?.[0], 'company-stamp')}
                  />
                  {brandingForm.company_stamp_url && (
                    <img src={brandingForm.company_stamp_url} alt="Company stamp" className="mt-2 h-20 object-contain" />
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">{t('settings.primary_color', 'Primary Color')}</label>
                  <input
                    type="color"
                    className="input-field h-10"
                    value={brandingForm.primary_color}
                    onChange={(e) => setBrandingForm({ ...brandingForm, primary_color: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('settings.secondary_color', 'Secondary Color')}</label>
                  <input
                    type="color"
                    className="input-field h-10"
                    value={brandingForm.secondary_color}
                    onChange={(e) => setBrandingForm({ ...brandingForm, secondary_color: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">{t('settings.header_background', 'Header Background')}</label>
                  <input
                    type="color"
                    className="input-field h-10"
                    value={brandingForm.header_bg_color}
                    onChange={(e) => setBrandingForm({ ...brandingForm, header_bg_color: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('settings.header_text_color', 'Header Text Color')}</label>
                  <input
                    type="color"
                    className="input-field h-10"
                    value={brandingForm.header_text_color}
                    onChange={(e) => setBrandingForm({ ...brandingForm, header_text_color: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">{t('settings.sidebar_background', 'Sidebar Background')}</label>
                  <input
                    type="color"
                    className="input-field h-10"
                    value={brandingForm.sidebar_bg_color}
                    onChange={(e) => setBrandingForm({ ...brandingForm, sidebar_bg_color: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">{t('settings.sidebar_text_color', 'Sidebar Text Color')}</label>
                  <input
                    type="color"
                    className="input-field h-10"
                    value={brandingForm.sidebar_text_color}
                    onChange={(e) => setBrandingForm({ ...brandingForm, sidebar_text_color: e.target.value })}
                  />
                </div>
              </div>
              <button type="button" onClick={saveBranding} className="btn-primary">
                {t('settings.save_branding', 'Save Branding')}
              </button>
            </div>
          </div>
        )}

        {(isAdmin || isHR) && (
          <div className="card">
            <h2 className="text-lg font-semibold text-navy mb-4 flex items-center">
              <Calendar className="w-5 h-5 mr-2 text-sand" />
              {t('settings.leave_policy_standards', 'Leave Policy Standards')}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t('settings.annual_days', 'Annual Days')}</label>
                <input
                  type="number"
                  min="0"
                  className="input-field"
                  value={leavePolicy.annual_days}
                  onChange={(e) => setLeavePolicy((p) => ({ ...p, annual_days: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('settings.sick_days', 'Sick Days')}</label>
                <input
                  type="number"
                  min="0"
                  className="input-field"
                  value={leavePolicy.sick_days}
                  onChange={(e) => setLeavePolicy((p) => ({ ...p, sick_days: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('settings.monthly_hours', 'Monthly Hours')}</label>
                <input
                  type="number"
                  min="0"
                  className="input-field"
                  value={leavePolicy.monthly_hours}
                  onChange={(e) => setLeavePolicy((p) => ({ ...p, monthly_hours: e.target.value }))}
                />
              </div>
            </div>
            <button type="button" onClick={saveLeavePolicy} className="btn-primary mt-4">
              {t('settings.save_leave_policy', 'Save Leave Policy')}
            </button>
          </div>
        )}

        {/* Preferences */}
        <div className="card">
          <h2 className="text-lg font-semibold text-navy mb-4 flex items-center">
            <Globe className="w-5 h-5 mr-2 text-sand" />
            {t('settings.preferences', 'Preferences')}
          </h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                {t('settings.default_language', 'Default Language')}
              </label>
              <select
                value={companySettings.language}
                onChange={(e) => setCompanySettings({...companySettings, language: e.target.value})}
                className="input-field"
              >
                <option value="en">English</option>
                <option value="ar">العربية (Arabic)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="card">
          <h2 className="text-lg font-semibold text-navy mb-4 flex items-center">
            <Bell className="w-5 h-5 mr-2 text-sand" />
            {t('settings.notifications', 'Notifications')}
          </h2>
          <div className="space-y-3">
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={companySettings.notifications}
                onChange={(e) => setCompanySettings({...companySettings, notifications: e.target.checked})}
                className="rounded border-gray-300 text-sand focus:ring-sand"
              />
              <span className="ml-2 text-gray-700">{t('settings.enable_email_notifications', 'Enable email notifications')}</span>
            </label>
          </div>
        </div>

        {/* Security */}
        <div className="card">
          <h2 className="text-lg font-semibold text-navy mb-4 flex items-center">
            <Shield className="w-5 h-5 mr-2 text-sand" />
            {t('settings.security', 'Security')}
          </h2>
          <div className="space-y-6">
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={companySettings.twoFactor}
                onChange={(e) => setCompanySettings({...companySettings, twoFactor: e.target.checked})}
                className="rounded border-gray-300 text-sand focus:ring-sand"
              />
              <span className="ml-2 text-gray-700">{t('settings.enable_2fa', 'Enable Two-Factor Authentication')}</span>
            </label>

            <div className="border-t pt-4">
              <h3 className="text-md font-semibold text-navy mb-3 flex items-center">
                <Lock className="w-4 h-4 mr-2 text-sand" />
                {t('my_profile.update_password', 'Update Password')}
              </h3>
              <form onSubmit={handlePasswordUpdate} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('my_profile.new_password', 'New Password')}
                  </label>
                  <input
                    type="password"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    className="input-field"
                    placeholder="••••••••"
                    autoComplete="new-password"
                    disabled={loading}
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {t('my_profile.confirm_new_password', 'Confirm Password')}
                  </label>
                  <input
                    type="password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    className="input-field"
                    placeholder="••••••••"
                    autoComplete="new-password"
                    disabled={loading}
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full"
                >
                  {loading ? t('settings.updating', 'Updating...') : t('my_profile.update_password', 'Update Password')}
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Work Locations */}
        {(isAdmin || isHR) && (
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-navy flex items-center">
                <MapPin className="w-5 h-5 mr-2 text-sand" />
                {t('settings.work_locations', 'Work Locations (Geofence)')}
              </h2>
              <button type="button" onClick={openLocationModal} className="btn-primary flex items-center space-x-2">
                <Plus className="w-4 h-4" />
                <span>{t('settings.add_location', 'Add Location')}</span>
              </button>
            </div>

            {locations.length === 0 ? (
              <div className="text-sm text-gray-600">{t('settings.no_locations', 'No locations configured yet.')}</div>
            ) : (
              <div className="space-y-3">
                {locations.map((loc) => (
                  <div key={loc.id} className="border rounded-lg p-4 flex items-start justify-between gap-4">
                    <div>
                      <div className="font-semibold text-navy">{loc.name}</div>
                      <div className="text-sm text-gray-600 mt-1">
                        Radius: {loc.radius_meters}m • Lat: {loc.latitude} • Lng: {loc.longitude}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        Scope: {loc.user_id ? 'User' : loc.department_id ? 'Department' : loc.is_default ? 'Company default' : 'Company'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleLocationActive(loc)}
                      className={`px-3 py-1 rounded-lg text-sm ${
                        loc.is_active ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
                      }`}
                    >
                      {loc.is_active ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Save Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="btn-primary flex items-center space-x-2"
          >
            {loading ? (
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
            ) : (
              <span>{t('settings.save_all', 'Save All Settings')}</span>
            )}
          </button>
        </div>
      </form>

      {showLocationModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-lg w-full">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-navy">{t('settings.add_work_location', 'Add Work Location')}</h3>
                <button type="button" onClick={() => setShowLocationModal(false)}>
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">{t('full_name', 'Name')}</label>
                  <input
                    className="input-field"
                    value={locationForm.name}
                    onChange={(e) => setLocationForm({ ...locationForm, name: e.target.value })}
                    placeholder="e.g., HQ - Finance"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('settings.latitude', 'Latitude')}</label>
                    <input
                      className="input-field"
                      value={locationForm.latitude}
                      onChange={(e) => setLocationForm({ ...locationForm, latitude: e.target.value })}
                      placeholder="31.977631"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('settings.longitude', 'Longitude')}</label>
                    <input
                      className="input-field"
                      value={locationForm.longitude}
                      onChange={(e) => setLocationForm({ ...locationForm, longitude: e.target.value })}
                      placeholder="35.843258"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">{t('settings.google_maps_url_optional', 'Google Maps URL (optional)')}</label>
                  <input
                    className="input-field"
                    value={locationForm.maps_url}
                    onChange={(e) => setLocationForm({ ...locationForm, maps_url: e.target.value })}
                    placeholder="Paste a Google Maps link to auto-extract coordinates"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Tip: Links that contain <code>@lat,lng</code> will work best.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">{t('settings.radius_meters', 'Radius (meters)')}</label>
                  <input
                    type="number"
                    className="input-field"
                    value={locationForm.radius_meters}
                    onChange={(e) => setLocationForm({ ...locationForm, radius_meters: e.target.value })}
                    min="50"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Assign to Department (optional)</label>
                    <select
                      className="input-field"
                      value={locationForm.department_id}
                      onChange={(e) => setLocationForm({ ...locationForm, department_id: e.target.value, user_id: '' })}
                    >
                      <option value="">None</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>{d.name_en}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Assign to User (optional)</label>
                    <select
                      className="input-field"
                      value={locationForm.user_id}
                      onChange={(e) => setLocationForm({ ...locationForm, user_id: e.target.value, department_id: '' })}
                    >
                      <option value="">None</option>
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name || p.email} ({p.role})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-center">
                  <input
                    type="checkbox"
                    checked={locationForm.is_default}
                    onChange={(e) => setLocationForm({ ...locationForm, is_default: e.target.checked })}
                    className="rounded border-gray-300 text-sand focus:ring-sand"
                  />
                  <span className="ml-2 text-gray-700 text-sm">Set as company default (fallback)</span>
                </label>

                <div className="flex justify-end gap-3 pt-2">
                  <button type="button" onClick={() => setShowLocationModal(false)} className="px-4 py-2 border rounded-lg">
                    Cancel
                  </button>
                  <button type="button" onClick={createLocation} className="btn-primary">
                    Save Location
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Settings;