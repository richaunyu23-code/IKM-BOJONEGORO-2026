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

async function findUserByEmail(adminClient: ReturnType<typeof createClient>, email: string) {
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return { user: null, error };
    const user = data.users.find((candidate) => candidate.email?.toLowerCase() === email);
    if (user) return { user, error: null };
    if (data.users.length < 1000) return { user: null, error: null };
  }
  return { user: null, error: new Error("Pencarian akun melewati batas halaman.") };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed" }, 405);

  const token = request.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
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
  if (adminProfile?.role !== "admin") return respond({ error: "Hanya admin yang dapat mendaftarkan surveyor." }, 403);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Format permintaan tidak valid." }, 400);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return respond({ error: "Format permintaan tidak valid." }, 400);
  }

  const fields = payload as Record<string, unknown>;
  const displayName = typeof fields.display_name === "string" ? fields.display_name.trim() : "";
  const email = typeof fields.email === "string" ? fields.email.trim().toLowerCase() : "";
  const password = typeof fields.password === "string" ? fields.password : "";
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!displayName || displayName.length > 100) return respond({ error: "Nama wajib diisi dan maksimal 100 karakter." }, 400);
  if (email.length > 254 || !emailPattern.test(email)) return respond({ error: "Alamat email tidak valid." }, 400);
  if (password.length < 8 || password.length > 128) return respond({ error: "Password awal harus terdiri dari 8 sampai 128 karakter." }, 400);

  const { user: existingUser, error: lookupError } = await findUserByEmail(adminClient, email);
  if (lookupError) {
    console.error("Could not check existing Auth user:", lookupError.message);
    return respond({ error: "Tidak dapat memeriksa apakah akun sudah terdaftar." }, 500);
  }

  let existingProfile: { role: string } | null = null;
  if (existingUser) {
    const { data, error } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", existingUser.id)
      .maybeSingle();
    if (error) {
      console.error("Could not check existing user profile:", error.message);
      return respond({ error: "Tidak dapat memeriksa profil akun yang sudah ada." }, 500);
    }
    existingProfile = data;
    if (existingProfile?.role === "admin") {
      return respond({ error: "Email tersebut digunakan akun admin dan tidak dapat didaftarkan sebagai surveyor." }, 409);
    }
  }

  let userId: string;
  let createdUser = false;
  let passwordSet = false;
  if (!existingUser) {
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName },
    });
    if (error || !data.user) {
      return respond({ error: error?.message || "Akun Auth tidak berhasil dibuat." }, 400);
    }
    userId = data.user.id;
    createdUser = true;
    passwordSet = true;
  } else {
    userId = existingUser.id;
    if (!existingUser.email_confirmed_at) {
      const { data, error } = await adminClient.auth.admin.updateUserById(existingUser.id, {
        password,
        email_confirm: true,
        user_metadata: { ...(existingUser.user_metadata || {}), display_name: displayName },
      });
      if (error || !data.user) {
        return respond({ error: error?.message || "Akun yang menunggu konfirmasi tidak berhasil diaktifkan." }, 400);
      }
      passwordSet = true;
    }
  }

  const { error: profileWriteError } = await adminClient.from("profiles").upsert({
    id: userId,
    display_name: displayName,
    role: "surveyor",
  }, { onConflict: "id" });
  if (profileWriteError) {
    console.error("Could not save surveyor profile:", {
      code: profileWriteError.code,
      message: profileWriteError.message,
      details: profileWriteError.details,
      hint: profileWriteError.hint,
    });
    if (createdUser) {
      const { error: rollbackError } = await adminClient.auth.admin.deleteUser(userId);
      if (rollbackError) console.error("Could not roll back surveyor Auth user:", rollbackError.message);
    }
    return respond({ error: "Profil surveyor gagal disimpan. Periksa database sebelum mencoba kembali." }, 500);
  }

  return respond({ success: true, email, created: createdUser, passwordSet });
});
