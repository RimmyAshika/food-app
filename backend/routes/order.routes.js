import express from "express";
import isAuth from "../middlewares/isAuth.js";
import {
  acceptOrder,
  cancelOrder,
  getCurrentOrder,
  getDeliveryBoyAssignment,
  getDeliveryBoyOrders,
  getMyOrders,
  getOrderById,
  paymentFailed,
  placeOrder,
  rebroadcastAssignment,
  rejectOrder,
  sendDeliveryOtp,
  updateDeliveryStatus,
  updateOrderStatus,
  verifyDeliveryOtp,
  verifyPayment,
  verifyUpiPayment,
} from "../controllers/order.controllers.js";

const orderRouter = express.Router();

orderRouter.post("/place-order", isAuth, placeOrder);
orderRouter.post("/verify-payment", isAuth, verifyPayment);
orderRouter.post("/verify-upi-payment", isAuth, verifyUpiPayment);
orderRouter.post("/payment-failed", isAuth, paymentFailed);

orderRouter.get("/my-orders", isAuth, getMyOrders);
orderRouter.post("/send-delivery-otp", isAuth, sendDeliveryOtp);
orderRouter.post("/verify-delivery-otp", isAuth, verifyDeliveryOtp);
orderRouter.get("/get-current-order", isAuth, getCurrentOrder);
orderRouter.get("/get-assignments", isAuth, getDeliveryBoyAssignment);
orderRouter.get("/delivery-orders", isAuth, getDeliveryBoyOrders);

orderRouter.post("/update-status/:orderId/:shopId", isAuth, updateOrderStatus);
orderRouter.post("/rebroadcast/:orderId/:shopOrderId", isAuth, rebroadcastAssignment);
orderRouter.post("/delivery-status/:orderId/:shopOrderId", isAuth, updateDeliveryStatus);
orderRouter.post("/cancel-order/:orderId/:shopOrderId", isAuth, cancelOrder);
orderRouter.get("/accept-order/:assignmentId", isAuth, acceptOrder);
orderRouter.post("/accept-order/:assignmentId", isAuth, acceptOrder);
orderRouter.post("/reject-order/:assignmentId", isAuth, rejectOrder);
orderRouter.get("/get-order-by-id/:orderId", isAuth, getOrderById);

export default orderRouter;
