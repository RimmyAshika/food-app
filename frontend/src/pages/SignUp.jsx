import React, { useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { FaEyeSlash } from "react-icons/fa";
import { FaEye } from "react-icons/fa";
import { serverUrl } from "../App";
import { FcGoogle } from "react-icons/fc";
import { signInWithGoogle } from "../services/supabaseAuth";
import { ClipLoader } from 'react-spinners'
import { useDispatch } from "react-redux";
import { setUserData } from "../redux/userSlice";

const SignUp = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState();
  const [role, setRole] = useState("user");
  // const navigate=useNavigate();


  const validateEmail = (email) => {
    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
    return emailRegex.test(email);
  };
  const [fullName,setFullName]=useState("")
  const [password,setPassword]=useState("")
  const [mobile,setMobile]=useState("")
  const [email,setEmail]=useState("")
  const [err,setErr]=useState("")
  const [loading,setLoading]=useState(false)
  const [googleLoading, setGoogleLoading] = useState(false);
  const dispatch=useDispatch()

  const handleSubmit = async (e) => {
    setLoading(true)
    e.preventDefault();

    if (!validateEmail(email)) {
      setEmailError("Please enter a valid email address(e.g abc@ex.com");
      setLoading(false)
      return;
    } else {
      setEmailError("");
    }

    try {
      const result = await axios.post(`${serverUrl}/api/auth/signup`,
        {
          fullName,
          email,
          password,
          mobile,
          role,
        },
        {
          withCredentials: true});
          console.log(result.data)
      dispatch(setUserData(result.data))
      setErr("")
      setLoading(false)
    } catch (err) {
      setErr(err?.response?.data?.message || err?.response?.data || "Registration failed");
      setLoading(false)
    }
  }; 

  const handleGoogleAuth = async () => {
    if (!mobile) {
      return setErr("mobile no is required");
    }
    setErr("");
    setGoogleLoading(true);
    try {
      const session = await signInWithGoogle({ role, mobile, fullName });
      if (!session?.access_token) {
        // Redirect flow in progress
        return;
      }
      const { data } = await axios.post(
        `${serverUrl}/api/auth/google-auth`,
        {
          token: session.access_token,
          fullName: fullName || session.user?.user_metadata?.full_name || session.user?.user_metadata?.name || "",
          role,
          mobile,
        },
        { withCredentials: true }
      );
      dispatch(setUserData(data));
      setErr("");
    } catch (error) {
      console.error("Google sign-up error:", error);
      const message =
        error?.response?.data?.message ||
        error.message ||
        "Google sign-up failed. Please try again.";
      setErr(message);
    } finally {
      setGoogleLoading(false);
    }
  };
  return (
    <div className="min-h-screen flex items-center justify-center  bg-[#FBEFEF]">
      <div className="bg-[#FEF2F4] shadow-xl rounded-3xl p-5 py-3  w-full max-w-md border-2 border-[#020101]"
      >
        <h2 className="text-3xl font-semibold text-center mb-6 text-black">
          Create Your Account
        </h2>

        <form className="space-y-4 text-black">

          <div className="mb-4 ">
            <label htmlFor="role" className="block font-medium mb-1">
              Role
            </label>
            <div className="flex gap-2">
              {["user", "owner", "deliveryboy"].map((r) => (
                <button
                  type="button"
                  key={r}
                  className="flex-1 border rounded-3xl px-3 py-2 text-center font-medium transition-colors cursor-pointer"
                  onClick={() => setRole(r)}
                  style={
                    role == r
                      ? { backgroundColor: "#f4aaaa", color: "black" }
                      : { border: `1px solid black `, color: "#333" }
                  }
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* FullName */}
          <div>
            <label htmlFor="fullname" className="block text-sm font-medium ">
              FullName
            </label>
            <input
              type="text"
              id="fullname"
              name="fullname"
              placeholder="Enter your full name"
              required
              className="mt-1 w-full p-2 border rounded-3xl focus:ring-2 focus:ring-[#800000]/40 focus:border-[#171212] outline-none"
              onChange={(e)=>setFullName(e.target.value)} value={fullName}/>
          </div>

          {/* Email */}
          <div>
            <label htmlFor="email" className="block text-sm font-medium ">
              Email
            </label>
            <input
              type="email"
              id="email"
              name="email"
              placeholder="Enter your email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (validateEmail(e.target.value)) {
                  setEmailError("");
                } else {
                  setEmailError("Invalid email format");
                }
                
              }}
              className={`mt-1 w-full p-2 border rounded-3xl focus:ring-2 focus:ring-[#800000]/40 focus:border-[#800000] outline-none ${
                emailError ? "border-red-500" : ""
              }`}
            />
            {emailError && (
              <p className="text-red-500 text-sm mt-1">{emailError}</p>
            )}
          </div>

          {/* mobile no*/}
          <div>
            <label htmlFor="mobile" className="block text-sm font-medium ">
              Mobile no
            </label>
            <input
              type="text"
              id="mobile"
              name="mobile"
              placeholder="Enter your mobile no"
              required
              className="mt-1 w-full p-2 border rounded-3xl focus:ring-2 focus:ring-[#800000]/40 focus:border-[#800000] outline-none"
              onChange={(e)=>setMobile(e.target.value)} value={mobile}
            />
          </div>

          {/* Password */}
          <div>
            <label htmlFor="password" className="block text-sm font-medium ">
              Password
            </label>
            <div className="relative">
              <input
                type={`${showPassword ? "text" : "password"}`}
                name="password"
                className="w-full border rounded-3xl px-3 py-2 focus:outline-none pr-10"
                placeholder="Enter your password"
                style={{
                  border: `1px solid black`,
                }}
                onChange={(e)=>setPassword(e.target.value)} value={password}
              />

              <button
              type="button"
                className="absolute right-3 top-2.5 text-gray-500"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {!showPassword ? <FaEye /> : <FaEyeSlash />}
              </button>
            </div>
          </div>


          {/* Submit Button */}
          <button
            type="submit"
            className="w-full text-black py-2 border-black border rounded-3xl text-lg font-medium cursor-pointer hover:underline transition-colors duration-300 disabled:opacity-50"
            onClick={handleSubmit}
            disabled={loading || googleLoading}>
            {loading?<ClipLoader size={30}/>:"Sign Up"}
          </button>
          {err && <p className="text-red-800 text-center my-10px">*{err}</p>}

          <button
            type="button"
            disabled={loading || googleLoading}
            className="w-full mt-2 flex items-center justify-center gap-2 border rounded-3xl px-4 py-2
           transition cursor-pointer duration-200 border-black hover:underline disabled:opacity-50"
            onClick={handleGoogleAuth}>
            {googleLoading ? (
              <ClipLoader size={20} />
            ) : (
              <>
                <FcGoogle size={30} /> <span> Sign up with Google</span>
              </>
            )}
          </button>
        </form>

        <p className="text-center text-lg text-gray-600 mt-4">
          Already have an account?{" "}
          <Link
            to="/signin"
            className="text-black font-medium hover:underline"
          >
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
};
export default SignUp;
