import mongoose from "mongoose";

const userSchema=new mongoose.Schema({
    fullName:{
        required:true,
        type:String
    },
    email:{
        type:String,
        required:true
    },
    password:{
        type:String,
        required:false
    },
    mobile:{
        type:String,
        required:false,
        default:""
    },
    role:{
        type:String,
        enum:["user","owner","deliveryboy"],
        required:true
    },
    resetOtp:{
        type:String
    },
    isOtpVerified:{
        type:Boolean,
        default:false
    },
    otpExpires:{
        type:Date
    },
    socketId:{
        type:String
    },
    isOnline:{
        type:Boolean,
        default:false
    },
    isAvailable:{
        type:Boolean,
        default:true
    },
    // geo json used for geographical type
    location:{
        type:{type:String,enum:['Point'],default:'Point'},
        coordinates:{type:[Number],default:[0,0]}  //1st 0 for lon 2nd 0 for lat

    }
},{timestamps:true})


userSchema.index({location:'2dsphere'})


export const User=mongoose.model("User",userSchema)