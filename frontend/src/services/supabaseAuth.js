import { supabase } from "../supabase";

const PENDING_OAUTH_KEY = "pending_oauth_signup";

/**
 * Saves signup role, mobile, and fullName in sessionStorage for OAuth redirect/popup survival.
 */
export const saveOAuthMetadata = (metadata) => {
  try {
    sessionStorage.setItem(PENDING_OAUTH_KEY, JSON.stringify(metadata));
  } catch (e) {
    console.error("Failed to store OAuth metadata in sessionStorage:", e);
  }
};

/**
 * Retrieves and clears stored signup metadata.
 */
export const getOAuthMetadata = () => {
  try {
    const raw = sessionStorage.getItem(PENDING_OAUTH_KEY);
    if (raw) {
      sessionStorage.removeItem(PENDING_OAUTH_KEY);
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error("Failed to read OAuth metadata from sessionStorage:", e);
  }
  return null;
};

/**
 * Initiates Google OAuth with Supabase.
 * Tries popup first for a smooth in-page experience; falls back to full-page redirect if popups are blocked.
 * @param {Object} [metadata] - Optional signup data { role, mobile, fullName }
 * @returns {Promise<any>} Resolves with the authenticated Supabase session
 */
export const signInWithGoogle = async (metadata = {}) => {
  saveOAuthMetadata(metadata);

  const callbackUrl = `${window.location.origin}/auth/callback`;

  // Get OAuth URL from Supabase
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl,
      skipBrowserRedirect: true,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });

  if (error) {
    throw new Error(error.message || "Failed to initialize Google authentication with Supabase");
  }

  if (!data?.url) {
    throw new Error("No authorization URL returned from Supabase OAuth provider");
  }

  // Calculate popup window center
  const width = 500;
  const height = 650;
  const left = window.screenX + (window.outerWidth - width) / 2;
  const top = window.screenY + (window.outerHeight - height) / 2;

  let popup = null;
  try {
    popup = window.open(
      data.url,
      "supabase_google_auth",
      `width=${width},height=${height},left=${left},top=${top},status=no,resizable=yes,scrollbars=yes`
    );
  } catch (err) {
    popup = null;
  }

  // Fallback to standard redirect if popup was blocked by browser
  if (!popup || popup.closed || typeof popup.closed === "undefined") {
    console.log("Popup blocked or not supported. Falling back to full-page redirect.");
    window.location.href = data.url;
    // Return a pending promise while page navigates
    return new Promise(() => {});
  }

  // Popup succeeded: listen for postMessage from /auth/callback
  return new Promise((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      clearInterval(timer);
      window.removeEventListener("message", handleMessage);
    };

    const handleMessage = (event) => {
      if (event.origin !== window.location.origin) return;

      if (event.data?.type === "SUPABASE_OAUTH_SUCCESS") {
        settled = true;
        cleanup();
        resolve(event.data.session);
      } else if (event.data?.type === "SUPABASE_OAUTH_ERROR") {
        settled = true;
        cleanup();
        reject(new Error(event.data?.error || "Google authentication was cancelled or failed."));
      }
    };

    const timer = setInterval(() => {
      if (popup.closed) {
        clearInterval(timer);
        if (!settled) {
          settled = true;
          cleanup();
          reject(new Error("Google sign-in window was closed before completion."));
        }
      }
    }, 800);

    window.addEventListener("message", handleMessage);
  });
};

/**
 * Signs out from Supabase Auth session locally and remotely.
 */
export const signOutWithSupabase = async () => {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.warn("Supabase signOut error:", error.message);
    }
  } catch (err) {
    console.error("Supabase signOut exception:", err);
  }
};

