import jwt from 'jsonwebtoken'

const isAuth=async(req,res,next)=>{
    try{
        const token=req.cookies?.token
        if(!token){
            return res.status(401)
            .json({message:"Authentication token not found. Please sign in."})
        }
        const decodeToken=jwt.verify(token,process.env.JWT_SECRET)
        req.userId=decodeToken.userId
        next()
    } catch (error) {
        console.log("isAuth ERROR:", error.message);
        if (error.name === "TokenExpiredError") {
            return res.status(401).json({ message: "Session expired. Please sign in again." });
        }
        return res.status(401).json({ message: "Unauthorized: invalid token" });
    }
};
export default isAuth