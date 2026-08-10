import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import { useTranslation } from 'react-i18next';
import { 
  Megaphone, Plus, Edit2, Trash2, Eye, X, Save,
  Calendar, Flag, ImageIcon, CheckCircle, AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';

const Announcements = () => {
  const { user, isAdmin, isHR } = useAuth();
  const { t } = useTranslation();
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState(null);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState(null);
  const [uploading, setUploading] = useState(false);
  
  const [formData, setFormData] = useState({
    title_en: '',
    title_ar: '',
    description_en: '',
    description_ar: '',
    image_url: '',
    image_bucket: '',
    image_path: '',
    start_date: new Date().toISOString().split('T')[0],
    end_date: '',
    priority: 'medium',
    is_active: true
  });

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  const fetchAnnouncements = async () => {
    try {
      setLoading(true);
      const companyId = user?.profile?.company_id;
      
      const { data, error } = await supabase
        .from('announcements')
        .select('*')
        .eq('company_id', companyId)
        .order('priority', { ascending: false })
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      setAnnouncements(data || []);
    } catch (error) {
      console.error('Error fetching announcements:', error);
      toast.error(t('announcements.load_failed', 'Failed to load announcements'));
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    setUploading(true);
    try {
      const companyId = user?.profile?.company_id;
      if (!companyId) throw new Error('Missing company');
      // If your Supabase bucket name differs, set REACT_APP_ANNOUNCEMENTS_BUCKET
      const bucket = process.env.REACT_APP_ANNOUNCEMENTS_BUCKET || 'announcements';
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      // Store per-company to keep tenant isolation in Storage RLS
      const filePath = `${companyId}/announcements/${fileName}`;
      
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(filePath, file, { upsert: false });
      
      if (uploadError) throw uploadError;

      // Use signed URLs for display so images work with RLS/private buckets too.
      const { data: signed, error: signedErr } = await supabase.storage
        .from(bucket)
        .createSignedUrl(filePath, 60 * 60); // 1 hour
      if (signedErr) throw signedErr;
      
      setFormData({
        ...formData,
        image_url: signed?.signedUrl || '',
        image_bucket: bucket,
        image_path: filePath
      });
      toast.success(t('announcements.image_uploaded', 'Image uploaded successfully'));
    } catch (error) {
      console.error('Error uploading image:', error);
      if (error?.message?.toLowerCase?.().includes('bucket not found')) {
        toast.error(t('announcements.bucket_missing', 'Storage bucket "announcements" not found. Please create it in Supabase Storage.'));
      } else if (error?.message?.toLowerCase?.().includes('row-level security')) {
        toast.error(t('announcements.upload_blocked_rls', 'Upload blocked by Storage RLS. Please add the Storage policies for the announcements bucket.'));
      } else {
        toast.error(error?.message || t('announcements.image_upload_failed', 'Failed to upload image'));
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const companyId = user?.profile?.company_id;
      const safeForm = {
        ...formData,
        // Ensure dashboard date filtering works even if end_date left empty
        end_date: formData.end_date || formData.start_date
      };
      
      if (editingAnnouncement) {
        const { error } = await supabase
          .from('announcements')
          .update(safeForm)
          .eq('id', editingAnnouncement.id);
        
        if (error) throw error;
        toast.success(t('announcements.updated', 'Announcement updated successfully'));
      } else {
        const { error } = await supabase
          .from('announcements')
          .insert([{
            ...safeForm,
            company_id: companyId,
            created_by: user.id
          }]);
        
        if (error) throw error;
        toast.success(t('announcements.created', 'Announcement created successfully'));
      }
      
      setShowModal(false);
      resetForm();
      fetchAnnouncements();
    } catch (error) {
      console.error('Error saving announcement:', error);
      toast.error(error.message);
    }
  };

  const handleDelete = async (announcement) => {
    if (window.confirm(`Are you sure you want to delete this announcement?`)) {
      try {
        const { error } = await supabase
          .from('announcements')
          .delete()
          .eq('id', announcement.id);
        
        if (error) throw error;
      toast.success(t('announcements.deleted', 'Announcement deleted successfully'));
        fetchAnnouncements();
      } catch (error) {
        console.error('Error deleting announcement:', error);
        toast.error(t('announcements.delete_failed', 'Failed to delete announcement'));
      }
    }
  };

  const handleEdit = (announcement) => {
    setEditingAnnouncement(announcement);
    setFormData({
      title_en: announcement.title_en,
      title_ar: announcement.title_ar,
      description_en: announcement.description_en || '',
      description_ar: announcement.description_ar || '',
      image_url: announcement.image_url || '',
      image_bucket: announcement.image_bucket || '',
      image_path: announcement.image_path || '',
      start_date: announcement.start_date,
      end_date: announcement.end_date,
      priority: announcement.priority,
      is_active: announcement.is_active
    });
    setShowModal(true);
  };

  const viewAnnouncement = (announcement) => {
    setSelectedAnnouncement(announcement);
    setShowViewModal(true);
  };

  const resetForm = () => {
    setEditingAnnouncement(null);
    setFormData({
      title_en: '',
      title_ar: '',
      description_en: '',
      description_ar: '',
      image_url: '',
      image_bucket: '',
      image_path: '',
      start_date: new Date().toISOString().split('T')[0],
      end_date: '',
      priority: 'medium',
      is_active: true
    });
  };

  const getPriorityColor = (priority) => {
    switch(priority) {
      case 'high': return 'text-red-600 bg-red-100';
      case 'medium': return 'text-yellow-600 bg-yellow-100';
      case 'low': return 'text-green-600 bg-green-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getPriorityText = (priority) => {
    switch(priority) {
      case 'high': return 'High';
      case 'medium': return 'Medium';
      case 'low': return 'Low';
      default: return priority;
    }
  };

  const isExpired = (endDate) => {
    return new Date(endDate) < new Date();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sand"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <h1 className="text-2xl font-bold text-navy flex items-center">
          <Megaphone className="w-6 h-6 mr-2 text-sand" />
          {t('announcements.title', 'Announcements')}
        </h1>
        {(isAdmin || isHR) && (
          <button onClick={() => { resetForm(); setShowModal(true); }} className="btn-primary flex items-center space-x-2">
            <Plus className="w-4 h-4" />
            <span>{t('create_announcement', 'Create Announcement')}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {announcements.length === 0 ? (
          <div className="col-span-full card text-center py-12">
            <Megaphone className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">{t('announcements.none_found', 'No announcements found')}</p>
          </div>
        ) : (
          announcements.map((announcement) => (
            <div
              key={announcement.id}
              className="card hover:shadow-lg transition-shadow cursor-pointer"
              onClick={() => viewAnnouncement(announcement)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') viewAnnouncement(announcement);
              }}
            >
              {announcement.image_url && (
                <img 
                  src={announcement.image_url} 
                  alt={announcement.title_en}
                  className="w-full h-48 object-cover rounded-t-lg mb-4"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              )}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className={`text-xs px-2 py-1 rounded-full ${getPriorityColor(announcement.priority)}`}>
                    {getPriorityText(announcement.priority)}
                  </span>
                  <span className={`text-xs px-2 py-1 rounded-full ${announcement.is_active && !isExpired(announcement.end_date) ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                    {announcement.is_active && !isExpired(announcement.end_date) ? 'Active' : 'Inactive'}
                  </span>
                </div>
                
                <h3 className="font-semibold text-navy text-lg">{announcement.title_en}</h3>
                <p className="text-gray-600 text-sm line-clamp-2">{announcement.description_en}</p>
                
                <div className="flex items-center text-xs text-gray-400 space-x-4">
                  <div className="flex items-center">
                    <Calendar className="w-3 h-3 mr-1" />
                    <span>{announcement.start_date} - {announcement.end_date}</span>
                  </div>
                </div>
                
                <div className="flex justify-end space-x-2 pt-3 border-t" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => viewAnnouncement(announcement)} className="text-blue-600 hover:text-blue-800">
                    <Eye className="w-4 h-4" />
                  </button>
                  {(isAdmin || isHR) && (
                    <>
                      <button onClick={() => handleEdit(announcement)} className="text-green-600 hover:text-green-800">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(announcement)} className="text-red-600 hover:text-red-800">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create/Edit Announcement Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">
                  {editingAnnouncement ? t('announcements.edit', 'Edit Announcement') : t('create_announcement', 'Create Announcement')}
                </h2>
                <button onClick={() => setShowModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('announcements.title_en', 'Title (English)')} *</label>
                    <input type="text" value={formData.title_en} onChange={(e) => setFormData({...formData, title_en: e.target.value})} className="input-field" required />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('announcements.title_ar', 'Title (Arabic)')} *</label>
                    <input type="text" value={formData.title_ar} onChange={(e) => setFormData({...formData, title_ar: e.target.value})} className="input-field" required />
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('announcements.description_en', 'Description (English)')}</label>
                  <textarea value={formData.description_en} onChange={(e) => setFormData({...formData, description_en: e.target.value})} className="input-field" rows="3" />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('announcements.description_ar', 'Description (Arabic)')}</label>
                  <textarea value={formData.description_ar} onChange={(e) => setFormData({...formData, description_ar: e.target.value})} className="input-field" rows="3" />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('image', 'Image')}</label>
                  <div className="flex items-center space-x-2">
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="flex-1" disabled={uploading} />
                    {uploading && <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-sand"></div>}
                  </div>
                  {formData.image_url && (
                    <img src={formData.image_url} alt={t('announcements.preview', 'Preview')} className="mt-2 w-32 h-32 object-cover rounded" />
                  )}
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('start_date', 'Start Date')} *</label>
                    <input type="date" value={formData.start_date} onChange={(e) => setFormData({...formData, start_date: e.target.value})} className="input-field" required />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('end_date', 'End Date')} *</label>
                    <input type="date" value={formData.end_date} onChange={(e) => setFormData({...formData, end_date: e.target.value})} className="input-field" required />
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('priority', 'Priority')}</label>
                    <select value={formData.priority} onChange={(e) => setFormData({...formData, priority: e.target.value})} className="input-field">
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('status', 'Status')}</label>
                    <select value={formData.is_active} onChange={(e) => setFormData({...formData, is_active: e.target.value === 'true'})} className="input-field">
                      <option value="true">Active</option>
                      <option value="false">Inactive</option>
                    </select>
                  </div>
                </div>
                
                <div className="flex justify-end space-x-3 pt-4">
                  <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border rounded-lg">{t('cancel', 'Cancel')}</button>
                  <button type="submit" className="btn-primary flex items-center space-x-2">
                    <Save className="w-4 h-4" />
                    <span>{t('save', 'Save')}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* View Announcement Modal */}
      {showViewModal && selectedAnnouncement && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full">
            <div className="p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <div className="flex items-center space-x-2 mb-2">
                    <span className={`text-xs px-2 py-1 rounded-full ${getPriorityColor(selectedAnnouncement.priority)}`}>
                      {getPriorityText(selectedAnnouncement.priority)}
                    </span>
                    <span className={`text-xs px-2 py-1 rounded-full ${selectedAnnouncement.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                      {selectedAnnouncement.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <h2 className="text-2xl font-bold text-navy">{selectedAnnouncement.title_en}</h2>
                  <p className="text-gray-600 text-sm mt-1">{selectedAnnouncement.title_ar}</p>
                </div>
                <button onClick={() => setShowViewModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              {selectedAnnouncement.image_url && (
                <img src={selectedAnnouncement.image_url} alt={selectedAnnouncement.title_en} className="w-full h-64 object-cover rounded-lg mb-4" />
              )}
              
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold text-navy">{t('announcements.description_en', 'English Description')}</h3>
                  <p className="text-gray-600">{selectedAnnouncement.description_en}</p>
                </div>
                <div>
                  <h3 className="font-semibold text-navy">{t('announcements.description_ar', 'Arabic Description')}</h3>
                  <p className="text-gray-600">{selectedAnnouncement.description_ar}</p>
                </div>
                <div className="flex items-center text-sm text-gray-500 space-x-4 pt-4 border-t">
                  <div className="flex items-center">
                    <Calendar className="w-4 h-4 mr-1" />
                    <span>{t('announcements.valid_range', { start: selectedAnnouncement.start_date, end: selectedAnnouncement.end_date, defaultValue: `Valid: ${selectedAnnouncement.start_date} - ${selectedAnnouncement.end_date}` })}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Announcements;