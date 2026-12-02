
import dotenv from 'dotenv';
dotenv.config({
    path:'./.env'
})
import connectDB from './config/db.js'
import { app, server } from './app.js';

const PORT = process.env.PORT || 5000;

connectDB()
.then(()=>{
    server.listen(PORT, ()=>{
        console.log(`server is running at :${PORT}`)
    })
})
.catch((error)=>{
    console.log("MONGOdb connection failed",error )
})




