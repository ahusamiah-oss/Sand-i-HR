import { supabase } from './supabaseClient';

export async function logAuditEvent({
  companyId,
  action,
  entityType,
  entityId,
  note,
  metadata
}) {
  // Fail-open: the product should keep working even if logging is blocked.
  try {
    if (!companyId || !action || !entityType || !entityId) return;
    if (!note || !note.trim()) return;

    await supabase.from('audit_logs').insert([
      {
        company_id: companyId,
        action,
        entity_type: entityType,
        entity_id: entityId,
        note: note.trim(),
        metadata: metadata || null
      }
    ]);
  } catch {
    // Intentionally ignore.
  }
}

