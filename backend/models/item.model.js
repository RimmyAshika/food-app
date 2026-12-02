import mongoose from "mongoose";

const itemsSchema=new mongoose.Schema({
    name:{
        type:String,
        required:true
    },
    image:{
        type:String,
        required:true
    },
    shop:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"Shop"
    },
    category:{
        type:String,
        enum:["Snacks",
            "Starters",
            "Main course",
            "Desserts",
            "Pizza",
            "Burgers",
            "South Indian",
            "North Indian",
            "Biryani",
            "Chinese",
            "Others"
        ],
        required:true
    },
    price:{
        type:Number,
        required:true,
        min:0
    },
    foodType:{
        type:String,
        enum:["veg","non veg"],
        required:true
    },
    rating:{
        average:{type:Number, default:0},
        count:{type:Number, default:0},

    }

},{timestamps:true})

const Item=mongoose.model("Item",itemsSchema)
export default Item