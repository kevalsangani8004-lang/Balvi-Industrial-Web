import { createClient } from "npm:@supabase/supabase-js@2";

const COMPANY_ID = "8f8e6a70-2a3e-4f01-8a4a-3b1623c0b001";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const secretKeyMap = Deno.env.get("SUPABASE_SECRET_KEYS");
  let adminSecret = "";
  if (secretKeyMap) {
    try {
      const values = JSON.parse(secretKeyMap) as Record<string, string>;
      adminSecret = values.default || Object.values(values)[0] || "";
    } catch {
      return reply({ error: "Hosted Edge Function secret-key configuration is invalid." }, 500);
    }
  }
  // Legacy fallback supports projects that have not yet created a Supabase
  // secret key. Both values stay in the hosted function environment.
  adminSecret = adminSecret || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!url || !adminSecret) return reply({ error: "Server account-management settings are missing." }, 500);

  const authHeader = request.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return reply({ error: "Sign in is required." }, 401);

  // The service-role credential exists only in this hosted function. Every
  // request is independently authenticated and authorized below.
  const admin = createClient(url, adminSecret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return reply({ error: "Your session is invalid or expired." }, 401);
  const callerId = authData.user.id;

  const { data: membership, error: membershipError } = await admin
    .from("company_memberships")
    .select("company_id,user_id,role_id,status")
    .eq("company_id", COMPANY_ID)
    .eq("user_id", callerId)
    .eq("status", "active")
    .maybeSingle();
  if (membershipError || !membership) return reply({ error: "Active BALVI company membership is required." }, 403);

  const { data: callerRole, error: roleError } = await admin
    .from("company_roles")
    .select("id,role_key")
    .eq("company_id", COMPANY_ID)
    .eq("id", membership.role_id)
    .maybeSingle();
  if (roleError || !callerRole) return reply({ error: "Your company role could not be verified." }, 403);

  const { data: permissions, error: permissionError } = await admin
    .from("role_permissions")
    .select("permission_key,allowed")
    .eq("company_id", COMPANY_ID)
    .eq("role_id", membership.role_id);
  if (permissionError) return reply({ error: "Your account permissions could not be verified." }, 403);
  const allowed = callerRole.role_key === "admin" ||
    (permissions || []).some((p) => p.permission_key === "users.manage" && p.allowed);
  const canManagePermissions = callerRole.role_key === "admin" ||
    (permissions || []).some((p) => p.permission_key === "permissions.manage" && p.allowed);
  if (!allowed) return reply({ error: "Your role cannot manage company users." }, 403);

  let requestBody: { operation?: string; data?: Record<string, unknown> };
  try {
    requestBody = await request.json();
  } catch {
    return reply({ error: "Request body must be valid JSON." }, 400);
  }
  const operation = String(requestBody.operation || "");
  const data = requestBody.data || {};

  if (operation === "list_users") {
    const { data: users, error } = await admin
      .from("company_memberships")
      .select("company_id,user_id,role_id,display_name,status,created_at,company_roles(role_key,display_name)")
      .eq("company_id", COMPANY_ID)
      .order("display_name");
    if (error) return reply({ error: "Company user list could not be loaded." }, 500);
    const { data: roles, error: rolesError } = await admin.from("company_roles")
      .select("role_key,display_name").eq("company_id", COMPANY_ID).order("role_key");
    if (rolesError) return reply({ error: "Company roles could not be loaded." }, 500);
    const { data: authUsers, error: authUsersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (authUsersError) return reply({ error: "User email addresses could not be loaded." }, 500);
    const emails = new Map((authUsers.users || []).map((u) => [u.id, u.email || ""]));
    return reply({ users: (users || []).map((u) => ({ ...u, email: emails.get(u.user_id) || "" })), roles: roles || [] });
  }

  if (operation === "get_roles_permissions") {
    if (!canManagePermissions) return reply({ error: "Your role cannot change company permissions." }, 403);
    const [{ data: roles, error: rolesError }, { data: catalog, error: catalogError },
      { data: rolePermissions, error: permissionsError }] = await Promise.all([
      admin.from("company_roles").select("id,role_key,display_name").eq("company_id", COMPANY_ID).order("role_key"),
      admin.from("permission_catalog").select("permission_key,module_key,action_key,description").order("module_key,permission_key"),
      admin.from("role_permissions").select("role_id,permission_key,allowed").eq("company_id", COMPANY_ID),
    ]);
    if (rolesError || catalogError || permissionsError) return reply({ error: "Role permissions could not be loaded." }, 500);
    return reply({ roles: roles || [], catalog: catalog || [], permissions: rolePermissions || [] });
  }

  if (operation === "create_user") {
    const email = String(data.email || "").trim().toLowerCase();
    const password = String(data.temporary_password || "");
    const displayName = String(data.display_name || "").trim().slice(0, 120);
    const roleKey = String(data.role_key || "operator");
    if (!email || !email.includes("@") || password.length < 12 || !displayName) {
      return reply({ error: "Enter a valid email, display name, and temporary password of at least 12 characters." }, 400);
    }
    if (roleKey === "admin" && callerRole.role_key !== "admin") {
      return reply({ error: "Only an administrator can assign the Administrator role." }, 403);
    }
    const { data: role, error: roleFindError } = await admin
      .from("company_roles").select("id,role_key").eq("company_id", COMPANY_ID).eq("role_key", roleKey).maybeSingle();
    if (roleFindError || !role) return reply({ error: "Choose a valid BALVI role." }, 400);

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName, company_id: COMPANY_ID },
    });
    if (createError || !created.user) return reply({ error: createError?.message || "User could not be created." }, 400);
    const { error: addMembershipError } = await admin.from("company_memberships").insert({
      company_id: COMPANY_ID, user_id: created.user.id, role_id: role.id,
      display_name: displayName, status: "active",
    });
    if (addMembershipError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return reply({ error: "Company membership could not be created; the new login was rolled back." }, 500);
    }
    return reply({ created: true, user_id: created.user.id, email });
  }

  if (operation === "set_user_status" || operation === "set_user_role") {
    const userId = String(data.user_id || "");
    if (!userId || userId === callerId) return reply({ error: "Select another company account for this change." }, 400);
    const { data: target, error: targetError } = await admin.from("company_memberships")
      .select("user_id,role_id,status").eq("company_id", COMPANY_ID).eq("user_id", userId).maybeSingle();
    if (targetError || !target) return reply({ error: "Company account was not found." }, 404);
    const { data: targetRole } = await admin.from("company_roles").select("role_key")
      .eq("company_id", COMPANY_ID).eq("id", target.role_id).maybeSingle();

    if (operation === "set_user_status") {
      const status = String(data.status || "");
      if (!(["active", "disabled"].includes(status))) return reply({ error: "Account status must be active or disabled." }, 400);
      if (status === "disabled" && targetRole?.role_key === "admin") {
        const { data: active } = await admin.from("company_memberships").select("user_id,role_id")
          .eq("company_id", COMPANY_ID).eq("status", "active");
        let activeAdmins = 0;
        for (const m of active || []) {
          const { data: r } = await admin.from("company_roles").select("role_key").eq("company_id", COMPANY_ID).eq("id", m.role_id).maybeSingle();
          if (r?.role_key === "admin") activeAdmins++;
        }
        if (activeAdmins <= 1) return reply({ error: "The last active administrator cannot be deactivated." }, 409);
      }
      const { error } = await admin.from("company_memberships").update({ status, updated_at: new Date().toISOString() })
        .eq("company_id", COMPANY_ID).eq("user_id", userId);
      if (error) return reply({ error: "Account status could not be changed." }, 500);
      return reply({ updated: true, status });
    }

    const roleKey = String(data.role_key || "");
    if (targetRole?.role_key === "admin" && roleKey !== "admin") {
      const { data: active } = await admin.from("company_memberships").select("user_id,role_id")
        .eq("company_id", COMPANY_ID).eq("status", "active");
      let activeAdmins = 0;
      for (const m of active || []) {
        const { data: r } = await admin.from("company_roles").select("role_key").eq("company_id", COMPANY_ID).eq("id", m.role_id).maybeSingle();
        if (r?.role_key === "admin") activeAdmins++;
      }
      if (activeAdmins <= 1) return reply({ error: "The last active administrator cannot be demoted." }, 409);
    }
    if (roleKey === "admin" && callerRole.role_key !== "admin") return reply({ error: "Only an administrator can assign the Administrator role." }, 403);
    const { data: role, error: roleFindError } = await admin.from("company_roles").select("id")
      .eq("company_id", COMPANY_ID).eq("role_key", roleKey).maybeSingle();
    if (roleFindError || !role) return reply({ error: "Choose a valid BALVI role." }, 400);
    const { error } = await admin.from("company_memberships").update({ role_id: role.id, updated_at: new Date().toISOString() })
      .eq("company_id", COMPANY_ID).eq("user_id", userId);
    if (error) return reply({ error: "Account role could not be changed." }, 500);
    return reply({ updated: true, role_key: roleKey });
  }

  if (operation === "set_role_permissions") {
    if (!canManagePermissions) return reply({ error: "Your role cannot change company permissions." }, 403);
    const roleKey = String(data.role_key || "");
    if (!roleKey || roleKey === "admin") return reply({ error: "Administrator permissions are fixed and cannot be removed." }, 400);
    const allowedInput = data.permissions;
    if (!Array.isArray(allowedInput)) return reply({ error: "Provide a permission list." }, 400);
    const { data: role, error: roleFindError } = await admin.from("company_roles").select("id")
      .eq("company_id", COMPANY_ID).eq("role_key", roleKey).maybeSingle();
    if (roleFindError || !role) return reply({ error: "Choose a valid BALVI role." }, 400);
    const { data: catalog, error: catalogError } = await admin.from("permission_catalog").select("permission_key");
    if (catalogError) return reply({ error: "Permission catalog could not be read." }, 500);
    const known = new Set((catalog || []).map((p) => p.permission_key));
    const requested = new Set(allowedInput.map(String));
    if ([...requested].some((key) => !known.has(key))) return reply({ error: "Permission list contains an unknown permission." }, 400);
    const rows = [...known].map((permission_key) => ({
      company_id: COMPANY_ID, role_id: role.id, permission_key, allowed: requested.has(permission_key),
      updated_at: new Date().toISOString(),
    }));
    const { error } = await admin.from("role_permissions").upsert(rows, { onConflict: "company_id,role_id,permission_key" });
    if (error) return reply({ error: "Role permissions could not be saved." }, 500);
    return reply({ updated: true, role_key: roleKey });
  }

  return reply({ error: "Unsupported account-management operation." }, 400);
});
