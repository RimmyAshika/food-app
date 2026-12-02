import mongoose from "mongoose";

const connectDB=async()=>{
    try{
        // console.log("Using Mongo URI:", process.env.MONGO_URI);
        await mongoose.connect(process.env.MONGO_URI)
        console.log("MongoDB connection established !!")   
    }
    catch(error){
        console.log("MongoDB connection failed",error)
        process.exit(1)
    }
}

export default connectDB