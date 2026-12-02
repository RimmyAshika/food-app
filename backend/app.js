
import dotenv from 'dotenv'
dotenv.config()
import cors from 'cors'
import express from 'express'
import cookieParser from 'cookie-parser'
import authRouter from './routes/auth.routes.js'
import userRouter from './routes/user.routes.js'
import shopRouter from './routes/shop.routes.js'
import itemRouter from './routes/item.routes.js'
import orderRouter from './routes/order.routes.js'
import http from 'http'
import {Server} from 'socket.io'
import connectDB from './config/db.js'
import {socketHandler} from './socket.js'

const allowedOrigins = [
    process.env.FRONTEND_URL,
    "https://quickbite-zaqn.onrender.com",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
].filter(Boolean);

const corsOriginCheck = (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
    }
    return callback(new Error("Not allowed by CORS"));
};

const app=express()
const server=http.createServer(app)

const io=new Server(server,{
    cors:{
        origin: corsOriginCheck,
        credentials:true,
        methods:['POST','GET']
    }
})

app.set("io",io)

const port=process.env.PORT || 5000
app.use(cors({
    origin: corsOriginCheck,
    credentials:true
}))

app.use(express.json({limit:"16kb"}))
app.use(express.urlencoded({extended:true,limit:"16kb"}))
app.use(express.static("public"))
app.use(cookieParser())

// routes declaration
app.use("/api/auth",authRouter)
app.use("/api/user",userRouter)
app.use("/api/shop",shopRouter)
app.use("/api/item",itemRouter)
app.use("/api/order",orderRouter)
socketHandler(io)

export { app, server }
