import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import axios from "axios";
import { ClipLoader } from "react-spinners";
import { supabase } from "../supabase";
import { serverUrl } from "../App";
import { setUserData } from "../redux/userSlice";
import { getOAuthMetadata } from "../services/supabaseAuth";

const AuthCallback = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let isSubscribed = true;

    const processAuth = async () => {
      try {
        // Check for error in query or hash params
        const queryParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
        const authError =
          queryParams.get("error_description") ||
          queryParams.get("error") ||
          hashParams.get("error_description") ||
          hashParams.get("error");

        if (authError) {
          if (window.opener) {
            window.opener.postMessage(
              { type: "SUPABASE_OAUTH_ERROR", error: authError },
              window.location.origin
            );
            window.close();
            return;
          }
          if (isSubscribed) setErrorMessage(authError);
          return;
        }

        // Retrieve the session from Supabase
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();

        if (error) {
          throw error;
        }

        // If session is not immediately ready, listen for the auth state change
        if (!session) {
          const { data: authListener } = supabase.auth.onAuthStateChange(
            async (event, newSession) => {
              if (event === "SIGNED_IN" && newSession) {
                authListener?.subscription?.unsubscribe();
                await handleSession(newSession);
              }
            }
          );
          return;
        }

        await handleSession(session);
      } catch (err) {
        console.error("Auth callback processing failed:", err);
        const msg = err.response?.data?.message || err.message || "Failed to complete authentication";
        if (window.opener) {
          window.opener.postMessage({ type: "SUPABASE_OAUTH_ERROR", error: msg }, window.location.origin);
          window.close();
          return;
        }
        if (isSubscribed) setErrorMessage(msg);
      }
    };

    const handleSession = async (session) => {
      if (!session?.access_token) {
        throw new Error("No access token found in Supabase session");
      }

      // If inside a popup, notify the parent window and close
      if (window.opener) {
        window.opener.postMessage(
          {
            type: "SUPABASE_OAUTH_SUCCESS",
            session,
          },
          window.location.origin
        );
        window.close();
        return;
      }

      // If in main window (redirect flow), communicate with backend directly
      const metadata = getOAuthMetadata() || {};
      const { data } = await axios.post(
        `${serverUrl}/api/auth/google-auth`,
        {
          token: session.access_token,
          role: metadata.role || "user",
          mobile: metadata.mobile || "",
          fullName:
            metadata.fullName ||
            session.user?.user_metadata?.full_name ||
            session.user?.user_metadata?.name ||
            "",
        },
        { withCredentials: true }
      );

      dispatch(setUserData(data));
      navigate("/", { replace: true });
    };

    processAuth();

    return () => {
      isSubscribed = false;
    };
  }, [dispatch, navigate]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#FBEFEF] p-4">
      <div className="bg-[#FEF2F4] shadow-xl rounded-2xl p-8 max-w-md w-full text-center border-2 border-black">
        {errorMessage ? (
          <div>
            <h2 className="text-2xl font-bold text-red-600 mb-2">Authentication Failed</h2>
            <p className="text-gray-800 mb-6">{errorMessage}</p>
            <button
              onClick={() => navigate("/signin", { replace: true })}
              className="px-6 py-2 bg-black text-white rounded-3xl hover:opacity-90"
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <ClipLoader size={40} color="#000" />
            <h2 className="text-xl font-medium text-black">Completing Google Sign In...</h2>
            <p className="text-sm text-gray-600">Please wait while we verify your account.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default AuthCallback;

