import { supabase } from './supabaseClient';

export function parseLatLngFromGoogleMapsUrl(url) {
  if (!url) return null;
  try {
    // Common format contains "@lat,lng,"
    const at = url.match(/@(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)/);
    if (at) return { lat: Number(at[1]), lng: Number(at[3]) };

    // Fallback: search for "q=lat,lng"
    const q = url.match(/[?&]q=(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)/);
    if (q) return { lat: Number(q[1]), lng: Number(q[3]) };
  } catch {
    // ignore
  }
  return null;
}

export function haversineDistanceMeters(a, b) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export async function getApplicableWorkLocation({ companyId, userId, departmentId }) {
  if (!companyId || !userId) return null;

  // Priority: user-specific > department-specific > company default
  const { data, error } = await supabase
    .from('work_locations')
    .select('*')
    .eq('company_id', companyId)
    .eq('is_active', true)
    .or(
      [
        `user_id.eq.${userId}`,
        departmentId ? `department_id.eq.${departmentId}` : null,
        'is_default.eq.true'
      ]
        .filter(Boolean)
        .join(',')
    )
    .order('user_id', { ascending: false })
    .order('department_id', { ascending: false })
    .order('is_default', { ascending: false })
    .limit(1);

  if (error) throw error;
  return data?.[0] || null;
}

