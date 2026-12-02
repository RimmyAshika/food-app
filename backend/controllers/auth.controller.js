import { User } from "../models/user.model.js"
import bcrypt from "bcryptjs"
import crypto from "crypto"
import genToken from "../util/token.js"
import { sendOtpMail } from "../util/mail.js"
import { verifySupabaseToken } from "../config/supabase.js"

    export const signUp=async(req,res)=>{
        try{
            const {fullName,email,password,mobile,role}=req.body
            let user=await User.findOne({email})
            if(user){
                return res.status(400).json({message:"user already exists."})
            }
            if(password.length<8){
                return res.status(400).json({message:"password must have 8 characters"})
            }
            if(String(mobile).length<10){
                return res
                .status(400)
                .json({
                    message:"mobile number must have at least 10 digits"
                })
            }
            const hashedPassword=await bcrypt.hash(password,10)
            user=await User.create({
                fullName,
                email,
                role,
                mobile,
                password:hashedPassword
            })
            
            const token=await genToken(user._id)
            res.cookie("token",token,{
                secure:process.env.NODE_ENV === "production",
                httpOnly:true,
                sameSite:"none"
            })
            return res
            .status(201).json(user)
        }
        catch(error){
            return res.status(500)
            .json(`sign up error ${error}`)
        }
    }

export const signIn=async(req,res)=>{
    try{
        const {email,password}=req.body
        const user=await User.findOne({email})
        if(!user){
            return res.status(400)
            .json({
                message:"user does not exits"
            })
        }
        const isMatch=await bcrypt.compare(password,user.password)
        if(!isMatch){
            return res.status(400)
            .json({
                message:"incorrect password"
            })
        }

        const token=await genToken(user._id)
        res.cookie("token",token,{
            secure:process.env.NODE_ENV === "production",
            httpOnly:true,
            sameSite:"none"
        })
        return res.status(200).json(user)
    }catch(error){
        return res.status(500)
        .json({
            message:`sign In error ${error}`
        })
    }
}

export const signOut=async(req,res)=>{
    try{
        res.clearCookie("token",{
            httpOnly:true,
            sameSite:"none",
            secure:process.env.NODE_ENV === "production"
        })
        return res.status(200)
        .json({message:"log out successfully"})
    }catch(error){
        return res.status(500)
        .json({message:`sign out error ${error}`})
    }
}

export const sendOtp =async (req,res)=>{
    try{
        const {email}=req.body
        const user=await User.findOne({email})
        if(!user){
            return res.status(400)
            .json({message:"User does not exist"})
        }
        const otp=Math.floor(1000 + Math.random() *9000).toString()
        user.resetOtp=otp
        user.otpExpires=Date.now()+5*60*1000
        user.isOtpVerified=false
        await user.save()
        await sendOtpMail(email,otp)
        return res.status(200)
        .json({message:"otp sent successfully"})
    }catch(error){
        return res.status(500)
        .json({message:`send otp error ${error}`})
    }
}

export const verifyOtp=async(req,res)=>{
    try{
        const {email,otp}=req.body
        const user=await User.findOne({email})
        if(!user || user.resetOtp!=otp || user.otpExpires<Date.now()){
            return res.status(400)
            .json({message:"inavlid/expired otp"})
        }
        user.isOtpVerified=true
        user.resetOtp=undefined
        user.otpExpires=undefined
        await user.save()
        return res.status(200)
        .json({message:"otp verify seccessfully"})
    }catch(error){
        return res.status(500)
        .json({message:`send otp error ${error}`})
    }
}

export const resetPassword=async(req,res)=>{
    try{
        const {email,newPassword}=req.body
        const user=await User.findOne({email})
        if(!user || !user.isOtpVerified){
            return res.status(400)
            .json({message:"otp verification required"})
        }
        const hashedPassword=await bcrypt.hash(newPassword,10)
        user.password=hashedPassword
        user.isOtpVerified=false
        await user.save()
        return res.status(200)
        .json({message:"password reset successfully"})
    }catch(error){
        return res.status(500)
        .json(`reset password error ${error}`)
    }
}

export const googleAuth=async(req,res)=>{
    try {
        const {token,fullName,mobile,role}=req.body
        if(!token){
            return res.status(400).json({message:"Authentication token is required"})
        }

        let supabaseUser
        try {
            supabaseUser = await verifySupabaseToken(token)
        } catch (verifyError) {
            console.error("Supabase token verification failed:", verifyError.message)
            return res.status(401).json({
                message: "Invalid or expired session. Please sign in again.",
                error: verifyError.message
            })
        }

        const email = supabaseUser?.email
        if(!email){
            return res.status(400).json({message:"No email found in authenticated Google account"})
        }

        let user = await User.findOne({email})

        if(user){
            // Existing user: log in without creating a duplicate
            const appToken = await genToken(user._id)
            res.cookie("token",appToken,{
                secure:process.env.NODE_ENV === "production",
                httpOnly:true,
                sameSite:"none"
            })
            return res.status(200).json(user)
        }

        // New user: create in MongoDB
        const resolvedFullName =
            fullName ||
            supabaseUser.user_metadata?.full_name ||
            supabaseUser.user_metadata?.name ||
            email.split("@")[0]

        const resolvedRole = ["user","owner","deliveryboy"].includes(role) ? role : "user"
        const resolvedMobile = mobile || ""

        // Generate secure random password for schema compatibility & security
        const randomPassword = crypto.randomBytes(32).toString("hex")
        const hashedPassword = await bcrypt.hash(randomPassword, 10)

        user = await User.create({
            fullName: resolvedFullName,
            email,
            password: hashedPassword,
            mobile: resolvedMobile,
            role: resolvedRole
        })

        const appToken = await genToken(user._id)
        res.cookie("token",appToken,{
            secure:process.env.NODE_ENV === "production",
            httpOnly:true,
            sameSite:"none"
        })
        return res.status(201).json(user)
    } catch (error) {
        console.error("google auth error:", error)
        if(error.code === 11000){
            return res.status(400).json({message:"A user with this email already exists."})
        }
        return res.status(500).json({message:`Google authentication error: ${error.message || error}`})
    }
}
