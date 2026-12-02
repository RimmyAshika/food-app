import mongoose from 'mongoose'

const shopOrderItemSchema=new mongoose.Schema({
    item:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"Item",
        required:true
    },
    name:String,
    price:Number,
    quantity:Number
},{timestamps:true})


const shopOrderSchema=new mongoose.Schema({
    shop:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"Shop",
        required:true
    },
    owner:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        required:true
    },
    subtotal:Number,
    shopOrderItems:[shopOrderItemSchema],
    status:{
        type:String,
        enum:["pending","preparing","accepted","assigned","picked up","out of delivery","delivered","cancelled"],
        default:"pending"
    },
    assignment:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"DeliveryAssignment"
    },
    assignedDeliveryBoy:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User"
    },
    estimatedDeliveryTime:{
        type:Date,
        default:null
    },
    acceptedAt:{
        type:Date,
        default:null
    },
    pickedUpAt:{
        type:Date,
        default:null
    },
    deliveryOtpHash:{
        type:String,
        default:null
    },
    deliveryOtpEncrypted:{
        type:String,
        default:null
    },
    otpExpires:{
        type:Date,
        default:null
    },
    otpAttempts:{
        type:Number,
        default:0
    },
    otpLastSentAt:{
        type:Date,
        default:null
    },
    deliveredAt:{
        type:Date,
        default:null
    },
    cancelledAt:{
        type:Date,
        default:null
    },
    cancelledBy:{
        type:String,
        default:null
    },
    cancellationReason:{
        type:String,
        default:""
    },
    statusHistory:[{
        status:{type:String,required:true},
        timestamp:{type:Date,default:Date.now},
        note:{type:String,default:""}
    }]
    
},{timestamps:true})

const orderSchema=new mongoose.Schema({
    user:{
        type:mongoose.Schema.Types.ObjectId,
        ref:"User",
        required:true
    },
    paymentMethod:{
        type:String,
        enum:['cod','online','upi_qr'],
        required:true
    },
    deliveryAddress:{
        text:{
            type:"String",
            required:true
        },
        latitude:{
            type:Number,
            required:true
        },
         longitude:{
            type:Number,
             required:true
        }
},
    totalAmount:{
        type:Number,
    },
    shopOrders:[shopOrderSchema],
    payment:{
        type:Boolean,
        default:false
    },
    razorpayOrderId:{
        type:String,
        default:""
    },
    razorpayPaymentId:{
        type:String,
        default:""
    },
    upiRefId:{
        type:String,
        default:""
    },
},{timestamps:true})

const Order=mongoose.model("Order",orderSchema)

export default Order