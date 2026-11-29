import { createClient } from "npm:@supabase/supabase-js@2.58.0";
import { handleGuestSubmit, type GuestDeps } from "../_shared/guestsubmit.ts";

function makeDeps(): GuestDeps {
  const url = Deno.env.get("SUPABASE_URL")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  return {
    env: {
      allowedOrigins: (Deno.env.get("ALLOWED_ORIGINS") || "").split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean),
      salt: Deno.env.get("RATE_LIMIT_SALT") || "",
    },
    async rpc(name, args) { const r = await admin.rpc(name, args); return { data: r.data, error: r.error ? { message: r.error.message } : null }; },
  };
}
Deno.serve((req) => handleGuestSubmit(req, makeDeps()));
