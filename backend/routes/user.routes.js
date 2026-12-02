import express from "express";
import isAuth from "../middlewares/isAuth.js";
import {
  getCurrentUser,
  updateDeliveryAvailability,
  updateUserLocation,
} from "../controllers/user.controller.js";

const userRouter = express.Router();

userRouter.get("/current", isAuth, getCurrentUser);
userRouter.post("/update-location", isAuth, updateUserLocation);
userRouter.post("/availability", isAuth, updateDeliveryAvailability);

export default userRouter;
