import React, { useState } from "react";
import { data, useNavigate } from "react-router-dom";
import axios from "axios";
import { serverUrl } from "../App";
import {IoIosArrowRoundBack} from 'react-icons/io'
import { ClipLoader } from "react-spinners";

function ForgotPassword() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const navigate = useNavigate();
  const [loading,setLoading]= useState(false)
  const [err,setErr]=useState("")

  const handleSendOtp = async () => {
    setLoading(true)
    try {
      const result = await axios.post(
        `${serverUrl}/api/auth/send-otp`,
        { email },
        { withCredentials: true }
      );
      console.log(result);
      setErr("")
      setStep(2);
      setLoading(false)
    } catch (error) {
        setErr("SEND OTP ERROR =", error.response?.data);
        setLoading(false)
    }
  };

  const handleVerifyOtp=async()=>{
    setLoading(true)
    try{
      const result=await axios.post(
        `${serverUrl}/api/auth/verify-otp`,
      {email,otp},{withCredentials:true})
      console.log(result)
      setLoading(false)
      setStep(3)
    }catch(error){
    setErr(error?.response?.data?.message)
    setLoading(false)
  }
  }
  const handleResetPassword = async () => {
    if (newPassword != confirmPassword) {
      return null;
    }
    setLoading(true)
    try {
      const result = await axios.post(
        `${serverUrl}/api/auth/reset-password`,
        { email, newPassword },
        { withCredentials: true }
      );
      console.log(result);
      setLoading(false)
      navigate("/signin");
    } catch (error) {
      setErr(error?.response?.data?.message);
      setLoading(false)
    }
  };
  return (
    <div className="flex w-full items-center justify-center min-h-screen p-4 bg-[#dbc2b6] ">
      <div className="bg-[#efd3d3] border-2 rounded-3xl shadow-lg w-full max-w-md p-8 ">
        <div className="flex items-center gap-4 mb-4">
          <IoIosArrowRoundBack
            size={45}
            className="text-[#420909] cursor-pointer"
            onClick={() => navigate("/signin")}
          />
          <h1 className="text-2xl font-bold text-center text-[#420909]">
            Forgot Password
          </h1>
        </div>
        {step == 1  
        &&
         <div>
          <div className="mb-4">
            <label
              htmlFor="email"
              className="block text-[#220202] font-medium mb-1"
            >
              Email
            </label>
            <input
              type="email"
              className="w-full border rounded-3xl px-3 py-2 focus:outline-none focus:border-red-900"
              placeholder="Enter your email"
               onChange={(e)=>setEmail(e.target.value)}value={email}/>
          </div>
          <button className={`w-full font-semibold py-2 rounded-3xl transition duration-200 hover:bg-[#882a38] text-[#f0cbcb]
            bg-[#2e0802] cursor-pointer`} onClick={handleSendOtp}>
              Send OTP
              </button>
         </div>}
          {step==2
            &&
            <div>
               <div className="mb-6">
            <label
              htmlFor="email"
              className="block text-gray-700 font-medium mb-1"
            >
              OTP
            </label>
            <input
              type="text"
              className="w-full border rounded-3xl px-3 py-2 focus:outline-none focus:border-r-red-900"
              placeholder="Enter OTP"
               onChange={(e)=>setOtp(e.target.value)}value={otp}/>
          </div>
          <button className={`w-full font-semibold py-2 rounded-3xl transition duration-200 bg-[#2b0202] text-[#ffff]
            hover:bg-[#984a4a] cursor-pointer`} onClick={handleVerifyOtp}   disabled={loading}>
            {loading?<ClipLoader size={30} color='white'/>:"verify otp"}
              
              </button>
              {err && <p className="text-red-800 text-center my-10px">*{err}</p>}

            </div>
          }
          {step==3
          &&
          <div>
             <div className="mb-6">
            <label
              htmlFor="newPassword"
              className="block text-gray-700 font-medium mb-1"
            >
              New Password
            </label>
            <input
              type="password"
              className="w-full border rounded-3xl px-3 py-2 focus:outline-none focus:border-red-900"
              placeholder="Enter your new Password"
               onChange={(e)=>setNewPassword(e.target.value)}value={newPassword}/>
          </div>
           <div className="mb-4">
            <label
              htmlFor="ConfirmPassword"
              className="block text-gray-700 font-medium mb-1"
            >
              Confirm Password
            </label>
            <input
              type="password"
              className="w-full border rounded-3xl px-3 py-2 focus:outline-none focus:border-red-900"
              placeholder="Confirm Password"
               onChange={(e)=>setConfirmPassword(e.target.value)}value={confirmPassword}/>
          </div>
          <button className={`w-full font-semibold py-2 rounded-3xl transition duration-200 text-[#f3e2d1] bg-[#2b0202]
            hover:bg-[#7f4646] cursor-pointer`} onClick={handleResetPassword}  disabled={loading}>
            {loading?<ClipLoader size={30} color='white'/>:"Reset Password"}
              
              </button>
              {err && <p className="text-red-800 text-center my-10px">*{err}</p>}
         </div>}
      </div>
    </div>
  );
}

export default ForgotPassword;
