import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return respond({ error: "Sesi login diperlukan." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Supabase function secrets are not configured.");
    return respond({ error: "Konfigurasi Edge Function belum lengkap." }, 500);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: userData, error: userError } = await authClient.auth.getUser(token);
  if (userError || !userData.user) return respond({ error: "Sesi login tidak valid." }, 401);

  const { data: adminProfile, error: profileError } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", userData.user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Could not verify admin profile:", profileError.message);
    return respond({ error: "Tidak dapat memverifikasi hak admin." }, 500);
  }
  if (adminProfile?.role !== "admin") return respond({ error: "Hanya admin yang dapat mengundang surveyor." }, 403);

  let payload: { emails?: unknown };
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Format permintaan tidak valid." }, 400);
  }
  if (!Array.isArray(payload.emails) || payload.emails.length < 1 || payload.emails.length > 15) {
    return respond({ error: "Kirim antara 1 dan 15 alamat email." }, 400);
  }

  const emails = payload.emails.map((email) => typeof email === "string" ? email.trim().toLowerCase() : "");
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (emails.some((email) => email.length > 254 || !emailPattern.test(email))) return respond({ error: "Satu atau lebih alamat email tidak valid." }, 400);
  if (new Set(emails).size !== emails.length) return respond({ error: "Daftar email berisi duplikat." }, 400);

  const results: Array<{ email: string; success: boolean; error?: string }> = [];
  for (const email of emails) {
    const { data: invited, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email);
    if (inviteError || !invited.user) {
      results.push({ email, success: false, error: inviteError?.message || "User tidak berhasil dibuat." });
      continue;
    }

    const { error: profileWriteError } = await adminClient.from("profiles").upsert({
      id: invited.user.id,
      display_name: email.split("@")[0],
      role: "surveyor",
    }, { onConflict: "id" });
    if (profileWriteError) {
      console.error("Could not save invited user profile:", {
        code: profileWriteError.code,
        message: profileWriteError.message,
        details: profileWriteError.details,
        hint: profileWriteError.hint,
      });
      const { error: rollbackError } = await adminClient.auth.admin.deleteUser(invited.user.id);
      if (rollbackError) {
        console.error("Could not roll back invited user:", rollbackError.message);
        results.push({ email, success: false, error: "Profil gagal disimpan dan akun undangan belum berhasil dibatalkan. Hubungi admin untuk memperbaiki profil sebelum mencoba lagi." });
      } else {
        results.push({ email, success: false, error: "Profil gagal disimpan; akun undangan dibatalkan dan tautan email tidak berlaku. Periksa konfigurasi database, lalu coba undang ulang." });
      }
      continue;
    }
    results.push({ email, success: true });
  }

  return respond({ results });
});
