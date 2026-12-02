
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { FaEyeSlash } from "react-icons/fa";
import { FaEye } from "react-icons/fa";
import { serverUrl } from "../App";
import { signInWithGoogle } from "../services/supabaseAuth";
import { FcGoogle } from "react-icons/fc";
import { ClipLoader } from "react-spinners";
import { useDispatch } from "react-redux";
import { setUserData } from "../redux/userSlice";

const SignIn = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState("");
  const navigate = useNavigate();
  const [err,setErr]=useState("")
  const [loading,setLoading]=useState(false)
  const [googleLoading, setGoogleLoading] = useState(false);
  const dispatch=useDispatch()

  // ✅ Email validation
  const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const [password,setPassword]=useState("")
  const [email,setEmail]=useState("")

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setLoading(true)
    if (!validateEmail(email)) {
      setEmailError("Please enter a valid email address(e.g abc@ex.com");
      setLoading(false)
      return;
    } else {
      setEmailError("");
    }

    try {
      const response = await axios.post(
        `${serverUrl}/api/auth/signin`,
        {
          email,
          password,
        },
        {
          withCredentials: true,
        }
      );

      dispatch(setUserData(response.data))
      console.log("login successfully",response)
      setErr("")
      setLoading(false)
    } catch (err) {
      setErr(err.response?.data?.message || err.response?.data || "Sign in failed");
      setLoading(false)
    }
  };

  const handleGoogleAuth = async () => {
    setErr("");
    setGoogleLoading(true);
    try {
      const session = await signInWithGoogle();
      if (!session?.access_token) {
        // Redirect flow in progress
        return;
      }
      const response = await axios.post(
        `${serverUrl}/api/auth/google-auth`,
        {
          token: session.access_token,
        },
        { withCredentials: true }
      );
      dispatch(setUserData(response.data));
      setErr("");
    } catch (error) {
      console.error("Google sign-in error:", error);
      const message =
        error.response?.data?.message ||
        error.message ||
        "Google sign-in failed. Please try again.";
      setErr(message);
    } finally {
      setGoogleLoading(false);
    }
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FBEFEF] ">
      <div className="bg-[#FEF2F4] shadow-xl rounded-2xl  p-8 w-full max-w-md border-2 border-black">
        <h2 className="text-3xl font-semibold text-center mb-6 text-black">
          Welcome Back
        </h2>

        <form  className="space-y-5 text-black">
          {/* Email */}
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium"
            >
              Email Address
            </label>
            <input
              type="email"
              id="email"
              name="email"
              placeholder="Enter your email"
              required
              onChange={(e) =>{
                setEmail(e.target.value)
                setEmailError(
                  validateEmail(e.target.value) ? "" : "Invalid email format"
                )
              }}
              className={`mt-1 w-full p-2 border rounded-3xl focus:ring-2 focus:ring-[#800000]/40 focus:border-[#800000] outline-none ${
                emailError ? "border-red-500" : ""
              }`}
            />
            {emailError && (
              <p className="text-red-500 text-sm mt-1">{emailError}</p>
            )}
          </div>

            {/* Password */}
                    <div>
                      <label htmlFor="password" className="block text-sm font-medium ">
                        Password
                      </label>
                      <div className="relative ">
                        <input
                          type={`${showPassword ? "text" : "password"}`}
                          name="password"
                          className="w-full border rounded-3xl px-3 py-2 focus:outline-none pr-10"
                          placeholder="Enter your password"
                          
                          style={{
                            border: `1px solid black`,
                          }}
                          onChange={(e)=>setPassword(e.target.value)} value={password}
                        required/>
          
                        <button
                        type="button"
                          className="absolute right-3 top-2.5 text-gray-500"
                          onClick={() => setShowPassword((prev) => !prev)}
                        >
                          {!showPassword ? <FaEye /> : <FaEyeSlash />}
                        </button>
                      </div>
                    </div>

                    <div className="text-right mb-4 text-black hover:underline font-medium cursor-pointer"
                     onClick={()=>navigate("/forgot-password")}>Forgot Password</div>
          {/* Submit Button */}
          <button
            type="button"
            className="w-full border border-black text-black cursor-pointer py-2 rounded-3xl text-lg font-medium hover:underline transition-colors duration-300 disabled:opacity-50"
            onClick={handleSubmit}
            disabled={loading || googleLoading}>
            {loading?<ClipLoader size={20}/>:"Sign In"}
          </button>
          {err && <p className="text-red-800 text-center my-10px">*{err}</p>}


            <button
              type="button"
              disabled={loading || googleLoading}
              className="w-full mt-2 flex items-center justify-center gap-2 border rounded-3xl px-4 py-2
             transition cursor-pointer duration-200 border-black text-black hover:underline disabled:opacity-50"
              onClick={handleGoogleAuth}>
              {googleLoading ? (
                <ClipLoader size={20} />
              ) : (
                <>
                  <FcGoogle size={30}/><span> Sign in with Google</span>
                </>
              )}
            </button>
        </form>

        <p className="text-center text-sm text-gray-800 mt-4">
          Don’t have an account?{" "}
          <Link
            to="/signup"
            className="text-black font-medium hover:underline"
          >
            Sign Up
          </Link>
        </p>
      </div>
    </div>
  );
};

export default SignIn;
