import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.warn(
    "Warning: SUPABASE_URL or SUPABASE key is missing in backend environment variables. Google OAuth verification will fail until configured."
  );
}

export const supabaseAdmin = createClient(supabaseUrl || process.env.SUPABASE_URL, supabaseKey || process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

/**
 * Verifies a Supabase JWT access token and returns the authenticated Supabase user.
 * @param {string} token - The access token passed from the client session
 * @returns {Promise<import("@supabase/supabase-js").User>}
 */
export const verifySupabaseToken = async (token) => {
  if (!token) {
    throw new Error("No authentication token provided");
  }

  const {
    data: { user },
    error,
  } = await supabaseAdmin.auth.getUser(token);

  if (error || !user) {
    throw new Error(error?.message || "Invalid or expired Supabase authentication token");
  }

  return user;
};

