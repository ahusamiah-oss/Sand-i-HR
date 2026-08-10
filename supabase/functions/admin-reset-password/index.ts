/// <reference types="https://deno.land/x/types@0.0.1/index.d.ts" />

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type Payload = {
  user_id: string;
  new_password: string;
  note: string;
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type",
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers":
          "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  try {
    // Note: In Supabase Dashboard, Edge Function secret names cannot start with `SUPABASE_`.
    // Use `URL` and `SERVICE_ROLE_KEY` as secret names.
    const supabaseUrl = Deno.env.get("URL");
    const serviceRoleKey = Deno.env.get("SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      return json(500, { error: "Missing URL or SERVICE_ROLE_KEY" });
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!jwt) return json(401, { error: "Missing bearer token" });

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    // Identify caller
    const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
    if (userErr || !userData?.user) return json(401, { error: "Invalid token" });
    const actorId = userData.user.id;

    const payload = (await req.json()) as Partial<Payload>;
    const user_id = payload.user_id?.trim();
    const new_password = payload.new_password;
    const note = payload.note?.trim();

    if (!user_id) return json(400, { error: "user_id is required" });
    if (!note) return json(400, { error: "note is required" });
    if (!new_password || new_password.length < 6) {
      return json(400, { error: "new_password must be at least 6 characters" });
    }

    // Load actor profile + verify admin
    const { data: actorProfile, error: actorProfileErr } = await admin
      .from("profiles")
      .select("id, company_id, role, is_active, full_name, email")
      .eq("id", actorId)
      .maybeSingle();
    if (actorProfileErr || !actorProfile) return json(403, { error: "Actor profile not found" });
    if (actorProfile.is_active === false) return json(403, { error: "Account is deactivated" });
    if (actorProfile.role !== "admin") return json(403, { error: "Admin role required" });

    // Load target profile (same company)
    const { data: targetProfile, error: targetProfileErr } = await admin
      .from("profiles")
      .select("id, company_id, role, email, full_name")
      .eq("id", user_id)
      .maybeSingle();
    if (targetProfileErr || !targetProfile) return json(404, { error: "Target profile not found" });
    if (targetProfile.company_id !== actorProfile.company_id) {
      return json(403, { error: "Cross-company action not allowed" });
    }

    // Reset password in Supabase Auth
    const { error: updateErr } = await admin.auth.admin.updateUserById(user_id, {
      password: new_password,
    });
    if (updateErr) return json(400, { error: updateErr.message });

    // Write audit log (best effort)
    await admin.from("audit_logs").insert([
      {
        company_id: actorProfile.company_id,
        actor_id: actorId,
        actor_name: actorProfile.full_name ?? actorProfile.email ?? null,
        action: "USER_PASSWORD_RESET",
        entity_type: "profile",
        entity_id: user_id,
        note,
        metadata: {
          target_email: targetProfile.email,
          target_role: targetProfile.role,
        },
      },
    ]);

    return json(200, { ok: true });
  } catch (e) {
    return json(500, { error: e?.message ?? "Unexpected error" });
  }
});

