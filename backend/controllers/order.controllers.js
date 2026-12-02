import DeliveryAssignment from "../models/deliveryAssignment.model.js";
import Order from "../models/order.model.js";
import Shop from "../models/shop.model.js";
import { User } from "../models/user.model.js";
import { sendDeliveryOtpMail } from "../util/mail.js";
import {
  decryptDeliveryOtp,
  encryptDeliveryOtp,
  generateSecureOtp,
  hashDeliveryOtp,
  verifyOtpHash,
} from "../util/otp.js";
import { emitToUser, isValidCoordinatePair } from "../socket.js";
import Razorpay from "razorpay";
import crypto from "crypto";
import dotenv from "dotenv";

dotenv.config();

const INITIAL_ESTIMATED_DELIVERY_MINUTES = 20;
const OTP_EXPIRY_MINUTES = 10;
const OTP_RESEND_COOLDOWN_SECONDS = 30;
const MAX_OTP_ATTEMPTS = 5;

const getRazorpayInstance = () => {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
};

const emitNewOrderToOwners = (io, order) => {
  if (!io || !order?.shopOrders) return;
  order.shopOrders.forEach((shopOrder) => {
    const ownerId = shopOrder.owner?._id || shopOrder.owner;
    const ownerSocketId = shopOrder.owner?.socketId;
    emitToUser(io, ownerId, ownerSocketId, "order:new", {
      _id: order._id,
      paymentMethod: order.paymentMethod,
      user: order.user,
      shopOrders: sanitizeShopOrderForRole(shopOrder, false),
      createdAt: order.createdAt,
      deliveryAddress: order.deliveryAddress,
      payment: order.payment,
    });
  });
};

const sanitizeShopOrderForRole = (shopOrderObj, isCustomerOwner) => {
  if (!shopOrderObj) return shopOrderObj;
  const obj =
    typeof shopOrderObj.toObject === "function"
      ? shopOrderObj.toObject()
      : { ...shopOrderObj };

  const hasValidOtp =
    Boolean(obj.deliveryOtpHash) &&
    !["delivered", "cancelled"].includes(obj.status) &&
    obj.otpExpires &&
    new Date(obj.otpExpires).getTime() > Date.now();

  const decryptedOtp =
    isCustomerOwner && hasValidOtp && obj.deliveryOtpEncrypted
      ? decryptDeliveryOtp(obj.deliveryOtpEncrypted)
      : null;

  // Never leak hashes, encrypted blobs, or attempt counters
  delete obj.deliveryOtpHash;
  delete obj.deliveryOtpEncrypted;
  delete obj.otpAttempts;

  if (isCustomerOwner) {
    obj.deliveryOtp = decryptedOtp;
    obj.otpExpires = decryptedOtp ? obj.otpExpires : null;
    obj.otpSent = Boolean(decryptedOtp);
  } else {
    delete obj.deliveryOtp;
    obj.otpExpires = hasValidOtp ? obj.otpExpires : null;
    obj.otpSent = hasValidOtp;
  }

  return obj;
};

const sanitizeOrderForViewer = (orderDoc, viewerId) => {
  const obj =
    typeof orderDoc.toObject === "function" ? orderDoc.toObject() : { ...orderDoc };
  const orderCustomerId = String(obj.user?._id || obj.user || "");
  const isCustomerOwner = Boolean(viewerId) && orderCustomerId === String(viewerId);
  if (Array.isArray(obj.shopOrders)) {
    obj.shopOrders = obj.shopOrders.map((so) =>
      sanitizeShopOrderForRole(so, isCustomerOwner)
    );
  }
  return obj;
};

const pushStatusHistory = (shopOrder, status, note = "") => {
  if (!Array.isArray(shopOrder.statusHistory)) {
    shopOrder.statusHistory = [];
  }
  const lastEntry = shopOrder.statusHistory[shopOrder.statusHistory.length - 1];
  if (!lastEntry || lastEntry.status !== status) {
    shopOrder.statusHistory.push({
      status,
      timestamp: new Date(),
      note,
    });
  }
};

const issueOtpForShopOrder = async (io, order, shopOrder) => {
  const otp = generateSecureOtp();
  const otpExpires = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
  shopOrder.deliveryOtpHash = hashDeliveryOtp(otp, order._id, shopOrder._id);
  shopOrder.deliveryOtpEncrypted = encryptDeliveryOtp(otp);
  shopOrder.otpExpires = otpExpires;
  shopOrder.otpAttempts = 0;
  shopOrder.otpLastSentAt = new Date();

  await order.save();

  if (order.user?.email) {
    sendDeliveryOtpMail(order.user, otp).catch((mailErr) => {
      console.log("Delivery OTP email failed (non-fatal):", mailErr.message);
    });
  }

  if (io && order.user) {
    const customerId = order.user._id || order.user;
    emitToUser(io, customerId, order.user.socketId, "delivery:otpGenerated", {
      orderId: String(order._id),
      shopOrderId: String(shopOrder._id),
      otp,
      otpExpires: otpExpires.toISOString(),
    });
  }

  return { otpExpires };
};

const findAvailableDeliveryBoys = async (deliveryAddress, excludeUserIds = []) => {
  const excludeSet = new Set(excludeUserIds.map((id) => String(id)));
  const longitude = Number(deliveryAddress?.longitude);
  const latitude = Number(deliveryAddress?.latitude);

  let candidateBoys = [];
  if (isValidCoordinatePair(latitude, longitude)) {
    try {
      candidateBoys = await User.find({
        role: "deliveryboy",
        isAvailable: { $ne: false },
        location: {
          $near: {
            $geometry: { type: "Point", coordinates: [longitude, latitude] },
            $maxDistance: 15000,
          },
        },
      }).select("-password -resetOtp -otpExpires");
    } catch (geoErr) {
      console.log("Geo query fallback to all available delivery boys:", geoErr.message);
    }
  }

  if (candidateBoys.length === 0) {
    candidateBoys = await User.find({
      role: "deliveryboy",
      isAvailable: { $ne: false },
    }).select("-password -resetOtp -otpExpires");
  }

  const candidateIds = candidateBoys.map((b) => b._id);
  const busyAssignments = await DeliveryAssignment.find({
    assignedTo: { $in: candidateIds },
    status: "assigned",
  }).populate("order", "shopOrders");

  const busyIdSet = new Set();
  for (const active of busyAssignments) {
    const so = active.order?.shopOrders?.find(
      (item) => String(item._id) === String(active.shopOrderId)
    );
    if (so && !["delivered", "cancelled"].includes(so.status)) {
      busyIdSet.add(String(active.assignedTo));
    }
  }

  return candidateBoys.filter(
    (b) => !busyIdSet.has(String(b._id)) && !excludeSet.has(String(b._id))
  );
};

const emitAssignmentToDeliveryBoys = (io, assignment, order, shopOrder, boys) => {
  if (!io || !assignment || !boys?.length) return;
  const payload = {
    assignmentId: assignment._id,
    orderId: order._id,
    shopOrderId: shopOrder._id,
    shopName: shopOrder.shop?.name || "Restaurant",
    shopAddress: shopOrder.shop?.address
      ? `${shopOrder.shop.address}${shopOrder.shop.city ? `, ${shopOrder.shop.city}` : ""}`
      : "",
    shopLocation: shopOrder.shop?.location || null,
    customerName: order.user?.fullName || "Customer",
    customerMobile: order.user?.mobile || "",
    deliveryAddress: order.deliveryAddress,
    items: shopOrder.shopOrderItems || [],
    subtotal: shopOrder.subtotal,
    totalAmount: order.totalAmount,
    paymentMethod: order.paymentMethod,
    payment: order.payment,
    status: shopOrder.status,
    estimatedDeliveryTime: shopOrder.estimatedDeliveryTime,
    createdAt: assignment.createdAt,
  };

  boys.forEach((boy) => {
    emitToUser(io, boy._id, boy.socketId, "order:assigned", {
      sentTo: boy._id,
      ...payload,
    });
  });
};

const emitOrderStatusUpdate = (io, order, shopOrder, extra = {}) => {
  if (!io || !order || !shopOrder) return;
  const payload = {
    orderId: String(order._id),
    shopId: String(shopOrder.shop?._id || shopOrder.shop),
    shopOrderId: String(shopOrder._id),
    status: shopOrder.status,
    userId: String(order.user?._id || order.user),
    estimatedDeliveryTime: shopOrder.estimatedDeliveryTime || null,
    acceptedAt: shopOrder.acceptedAt || null,
    pickedUpAt: shopOrder.pickedUpAt || null,
    deliveredAt: shopOrder.deliveredAt || null,
    cancelledAt: shopOrder.cancelledAt || null,
    cancellationReason: shopOrder.cancellationReason || "",
    assignedDeliveryBoy: shopOrder.assignedDeliveryBoy || null,
    statusHistory: shopOrder.statusHistory || [],
    ...extra,
  };

  emitToUser(io, order.user?._id || order.user, order.user?.socketId, "order:statusUpdated", payload);
  io.to(`order:${String(order._id)}`).emit("order:statusUpdated", payload);

  const ownerId = shopOrder.owner?._id || shopOrder.owner;
  if (ownerId) {
    emitToUser(io, ownerId, shopOrder.owner?.socketId, "order:statusUpdated", payload);
  }

  const deliveryBoyId = shopOrder.assignedDeliveryBoy?._id || shopOrder.assignedDeliveryBoy;
  if (deliveryBoyId) {
    emitToUser(
      io,
      deliveryBoyId,
      shopOrder.assignedDeliveryBoy?.socketId,
      "order:statusUpdated",
      payload
    );
  }
};

export const placeOrder = async (req, res) => {
  try {
    const { cartItems, paymentMethod, deliveryAddress, totalAmount } = req.body;
    if (!cartItems || cartItems.length === 0) {
      return res.status(400).json({ message: "cart is empty" });
    }
    if (!deliveryAddress?.text || !deliveryAddress?.latitude || !deliveryAddress?.longitude) {
      return res.status(400).json({ message: "send complete delivery address" });
    }

    const groupItemsByShop = {};
    cartItems.forEach((item) => {
      const shopId = item.shop;
      if (!groupItemsByShop[shopId]) {
        groupItemsByShop[shopId] = [];
      }
      groupItemsByShop[shopId].push(item);
    });

    const shopOrders = await Promise.all(
      Object.keys(groupItemsByShop).map(async (shopId) => {
        const shop = await Shop.findById(shopId).populate("owner");
        if (!shop) {
          throw new Error("SHOP_NOT_FOUND");
        }
        const items = groupItemsByShop[shopId];
        const subtotal = items.reduce(
          (sum, i) => sum + Number(i.price) * Number(i.quantity),
          0
        );
        return {
          shop: shop._id,
          owner: shop.owner._id,
          subtotal,
          shopOrderItems: items.map((i) => ({
            item: i.id,
            price: i.price,
            quantity: i.quantity,
            name: i.name,
          })),
          statusHistory: [
            {
              status: "pending",
              timestamp: new Date(),
              note: "Order placed by customer",
            },
          ],
        };
      })
    );

    if (paymentMethod === "upi_qr") {
      const newOrder = await Order.create({
        user: req.userId,
        paymentMethod: "upi_qr",
        deliveryAddress,
        totalAmount,
        shopOrders,
        payment: false,
      });

      return res.status(200).json({
        orderId: newOrder._id,
        totalAmount,
        upiId: process.env.UPI_ID || "quickbite@upi",
        merchantName: process.env.UPI_MERCHANT_NAME || "QuickBite",
      });
    }

    if (paymentMethod === "online") {
      const razorpay = getRazorpayInstance();
      let razorOrder;
      try {
        razorOrder = await razorpay.orders.create({
          amount: Math.round(Number(totalAmount) * 100),
          currency: "INR",
          receipt: `receipt_${Date.now()}`,
        });
      } catch (razorError) {
        console.error("Razorpay order creation error:", razorError);
        return res.status(500).json({
          message: `Failed to create payment order: ${
            razorError?.error?.description || razorError.message || razorError
          }`,
        });
      }

      const newOrder = await Order.create({
        user: req.userId,
        paymentMethod,
        deliveryAddress,
        totalAmount,
        shopOrders,
        razorpayOrderId: razorOrder.id,
        payment: false,
      });

      return res.status(200).json({
        razorOrder,
        orderId: newOrder._id,
      });
    }

    const newOrder = await Order.create({
      user: req.userId,
      paymentMethod,
      deliveryAddress,
      totalAmount,
      shopOrders,
    });
    await newOrder.populate("shopOrders.shopOrderItems.item", "name image price");
    await newOrder.populate("shopOrders.shop", "name address city state location");
    await newOrder.populate("shopOrders.owner", "fullName name socketId");
    await newOrder.populate("user", "fullName name email mobile");

    const io = req.app.get("io");
    emitNewOrderToOwners(io, newOrder);
    return res.status(201).json(sanitizeOrderForViewer(newOrder, req.userId));
  } catch (error) {
    if (error.message === "SHOP_NOT_FOUND") {
      return res.status(400).json({ message: "shop not found" });
    }
    return res.status(500).json({ message: `place order error ${error.message || error}` });
  }
};

export const verifyPayment = async (req, res) => {
  try {
    const { razorpay_payment_id, razorpay_order_id, razorpay_signature, orderId } = req.body;

    if (!razorpay_payment_id || !orderId) {
      return res.status(400).json({ message: "razorpay_payment_id and orderId are required" });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: "order not found" });
    }

    if (order.payment) {
      await order.populate("shopOrders.shopOrderItems.item", "name image price");
      await order.populate("shopOrders.shop", "name address city state location");
      await order.populate("shopOrders.owner", "fullName name socketId");
      await order.populate("user", "fullName name email mobile");
      return res.status(200).json(sanitizeOrderForViewer(order, req.userId));
    }

    const expectedOrderId = razorpay_order_id || order.razorpayOrderId;

    if (razorpay_signature && expectedOrderId) {
      const body = `${expectedOrderId}|${razorpay_payment_id}`;
      const expectedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(body.toString())
        .digest("hex");

      if (expectedSignature !== razorpay_signature) {
        return res
          .status(400)
          .json({ message: "Payment verification failed: Invalid signature" });
      }
    } else {
      try {
        const razorpay = getRazorpayInstance();
        const payment = await razorpay.payments.fetch(razorpay_payment_id);
        if (!payment || (payment.status !== "captured" && payment.status !== "authorized")) {
          return res
            .status(400)
            .json({ message: `Payment not completed. Status: ${payment?.status}` });
        }
      } catch (err) {
        console.error("Razorpay payment fetch error:", err);
        return res.status(400).json({ message: "Payment verification failed with Razorpay" });
      }
    }

    order.payment = true;
    order.razorpayPaymentId = razorpay_payment_id;
    if (razorpay_order_id) {
      order.razorpayOrderId = razorpay_order_id;
    }
    await order.save();

    await order.populate("shopOrders.shopOrderItems.item", "name image price");
    await order.populate("shopOrders.shop", "name address city state location");
    await order.populate("shopOrders.owner", "fullName name socketId");
    await order.populate("user", "fullName name email mobile");

    const io = req.app.get("io");
    emitNewOrderToOwners(io, order);
    return res.status(200).json(sanitizeOrderForViewer(order, req.userId));
  } catch (error) {
    console.error("verify payment error:", error);
    return res.status(500).json({ message: `verify payment error ${error.message || error}` });
  }
};

export const verifyUpiPayment = async (req, res) => {
  try {
    const { orderId, upiRefId } = req.body;
    if (!orderId) {
      return res.status(400).json({ message: "orderId is required" });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    if (order.payment) {
      await order.populate("shopOrders.shopOrderItems.item", "name image price");
      await order.populate("shopOrders.shop", "name address city state location");
      await order.populate("shopOrders.owner", "fullName name socketId");
      await order.populate("user", "fullName name email mobile");
      return res.status(200).json(sanitizeOrderForViewer(order, req.userId));
    }

    order.payment = true;
    order.paymentMethod = "upi_qr";
    order.upiRefId = upiRefId || `UPI_${Date.now()}`;
    await order.save();

    await order.populate("shopOrders.shopOrderItems.item", "name image price");
    await order.populate("shopOrders.shop", "name address city state location");
    await order.populate("shopOrders.owner", "fullName name socketId");
    await order.populate("user", "fullName name email mobile");

    const io = req.app.get("io");
    emitNewOrderToOwners(io, order);

    return res.status(200).json(sanitizeOrderForViewer(order, req.userId));
  } catch (error) {
    console.error("verify upi payment error:", error);
    return res.status(500).json({ message: `verify upi payment error ${error.message || error}` });
  }
};

export const paymentFailed = async (req, res) => {
  try {
    const { orderId } = req.body;
    if (!orderId) {
      return res.status(400).json({ message: "orderId is required" });
    }
    const order = await Order.findOne({ _id: orderId, user: req.userId, payment: false });
    if (order) {
      await Order.findByIdAndDelete(orderId);
      return res.status(200).json({ message: "Unpaid order cleaned up successfully" });
    }
    return res.status(200).json({ message: "No unpaid order found to clean up" });
  } catch (error) {
    console.error("payment failed cleanup error:", error);
    return res.status(500).json({ message: `payment failed error ${error.message || error}` });
  }
};

export const getMyOrders = async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user.role === "user") {
      const orders = await Order.find({
        user: req.userId,
        $or: [{ paymentMethod: "cod" }, { payment: true }],
      })
        .sort({ createdAt: -1 })
        .populate("shopOrders.shop", "name address city state location")
        .populate("shopOrders.owner", "fullName name email mobile")
        .populate("shopOrders.assignedDeliveryBoy", "fullName mobile location")
        .populate("shopOrders.shopOrderItems.item", "name image price");

      return res.status(200).json(orders.map((o) => sanitizeOrderForViewer(o, req.userId)));
    }

    if (user.role === "owner") {
      const orders = await Order.find({
        "shopOrders.owner": req.userId,
        $or: [{ paymentMethod: "cod" }, { payment: true }],
      })
        .sort({ createdAt: -1 })
        .populate("shopOrders.shop", "name address city state location")
        .populate("user", "fullName name email mobile")
        .populate("shopOrders.shopOrderItems.item", "name image price")
        .populate("shopOrders.assignedDeliveryBoy", "fullName mobile");

      const filteredOrders = orders
        .map((order) => {
          const matchedShopOrder = order.shopOrders.find(
            (o) => String(o.owner?._id || o.owner) === String(req.userId)
          );
          if (!matchedShopOrder) return null;
          return {
            _id: order._id,
            paymentMethod: order.paymentMethod,
            user: order.user,
            shopOrders: sanitizeShopOrderForRole(matchedShopOrder, false),
            createdAt: order.createdAt,
            deliveryAddress: order.deliveryAddress,
            payment: order.payment,
          };
        })
        .filter(Boolean);

      return res.status(200).json(filteredOrders);
    }

    return res.status(200).json([]);
  } catch (error) {
    return res.status(500).json({ message: `get my order error ${error.message || error}` });
  }
};

export const updateOrderStatus = async (req, res) => {
  try {
    const { orderId, shopId } = req.params;
    const { status } = req.body;

    const ownerAllowedStatuses = ["preparing", "accepted", "out of delivery"];
    if (!ownerAllowedStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid order status" });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const shopOrder = order.shopOrders.find((o) => String(o.shop) === String(shopId));
    if (!shopOrder) {
      return res.status(404).json({ message: "Shop order not found" });
    }

    if (String(shopOrder.owner) !== String(req.userId)) {
      return res.status(403).json({ message: "Not authorized to update this restaurant order" });
    }

    if (["delivered", "cancelled"].includes(shopOrder.status)) {
      return res.status(400).json({ message: `Order is already ${shopOrder.status}` });
    }

    if (["picked up", "out of delivery"].includes(shopOrder.status) && status !== "out of delivery") {
      return res
        .status(400)
        .json({ message: "Order is already with the delivery partner and cannot move backwards" });
    }

    if (shopOrder.status === "assigned" && status === "preparing") {
      // Allow owner to note preparing only before pickup without losing assigned state? Keep status assigned if already assigned.
      return res
        .status(400)
        .json({ message: "A delivery partner is already assigned to this order" });
    }

    // Apply transition
    const previousStatus = shopOrder.status;
    shopOrder.status = status;

    if (!shopOrder.estimatedDeliveryTime && ["accepted", "preparing", "out of delivery"].includes(status)) {
      shopOrder.estimatedDeliveryTime = new Date(
        Date.now() + INITIAL_ESTIMATED_DELIVERY_MINUTES * 60 * 1000
      );
    }
    if (status === "accepted" && !shopOrder.acceptedAt) {
      shopOrder.acceptedAt = new Date();
    }

    pushStatusHistory(shopOrder, status, `Updated by restaurant owner from ${previousStatus}`);

    let deliveryBoysPayload = [];
    let createdAssignment = null;
    let availableBoys = [];

    if ((status === "accepted" || status === "out of delivery") && !shopOrder.assignment) {
      availableBoys = await findAvailableDeliveryBoys(order.deliveryAddress);
      const candidates = availableBoys.map((b) => b._id);

      createdAssignment = await DeliveryAssignment.create({
        order: order._id,
        shop: shopOrder.shop,
        shopOrderId: shopOrder._id,
        brodcastedTo: candidates,
        status: "brodcasted",
      });

      shopOrder.assignment = createdAssignment._id;
      deliveryBoysPayload = availableBoys.map((b) => ({
        id: b._id,
        fullName: b.fullName,
        longitude: b.location?.coordinates?.[0] ?? null,
        latitude: b.location?.coordinates?.[1] ?? null,
        mobile: b.mobile,
      }));
    }

    await order.save();
    await order.populate("shopOrders.shop", "name address city state location");
    await order.populate("shopOrders.assignedDeliveryBoy", "fullName email mobile location socketId");
    await order.populate("shopOrders.owner", "fullName email mobile socketId");
    await order.populate("user", "fullName email mobile socketId");

    const updatedShopOrder = order.shopOrders.find(
      (o) => String(o.shop?._id || o.shop) === String(shopId)
    );
    const io = req.app.get("io");

    if (createdAssignment && availableBoys.length > 0 && io && updatedShopOrder) {
      emitAssignmentToDeliveryBoys(io, createdAssignment, order, updatedShopOrder, availableBoys);
    }

    if (io && updatedShopOrder) {
      emitOrderStatusUpdate(io, order, updatedShopOrder);
    }

    return res.status(200).json({
      shopOrder: sanitizeShopOrderForRole(updatedShopOrder, false),
      assignedDeliveryBoy: updatedShopOrder?.assignedDeliveryBoy || null,
      availableBoys: deliveryBoysPayload,
      assignment: updatedShopOrder?.assignment || null,
      estimatedDeliveryTime: updatedShopOrder?.estimatedDeliveryTime || null,
      message:
        availableBoys.length === 0 &&
        (status === "accepted" || status === "out of delivery") &&
        !updatedShopOrder?.assignedDeliveryBoy
          ? "Order status updated (no available delivery partners found right now — you can retry finding one)"
          : "Order status updated successfully",
    });
  } catch (error) {
    console.error("updateOrderStatus error:", error);
    return res.status(500).json({ message: `order status error ${error.message || error}` });
  }
};

export const rebroadcastAssignment = async (req, res) => {
  try {
    const { orderId, shopOrderId } = req.params;
    const order = await Order.findById(orderId)
      .populate("shopOrders.shop", "name address city state location")
      .populate("shopOrders.owner", "fullName socketId")
      .populate("user", "fullName email mobile socketId");

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const shopOrder = order.shopOrders.id(shopOrderId);
    if (!shopOrder) {
      return res.status(404).json({ message: "ShopOrder not found" });
    }

    if (String(shopOrder.owner?._id || shopOrder.owner) !== String(req.userId)) {
      return res.status(403).json({ message: "Not authorized" });
    }

    if (["delivered", "cancelled"].includes(shopOrder.status)) {
      return res.status(400).json({ message: `Cannot assign a ${shopOrder.status} order` });
    }

    if (shopOrder.assignedDeliveryBoy) {
      return res.status(400).json({ message: "Order is already assigned to a delivery partner" });
    }

    let assignment = shopOrder.assignment
      ? await DeliveryAssignment.findById(shopOrder.assignment)
      : null;

    const availableBoys = await findAvailableDeliveryBoys(order.deliveryAddress);
    const candidateIds = availableBoys.map((b) => b._id);

    if (!assignment) {
      assignment = await DeliveryAssignment.create({
        order: order._id,
        shop: shopOrder.shop._id || shopOrder.shop,
        shopOrderId: shopOrder._id,
        brodcastedTo: candidateIds,
        status: "brodcasted",
      });
      shopOrder.assignment = assignment._id;
      await order.save();
    } else if (assignment.status === "brodcasted") {
      assignment.brodcastedTo = candidateIds;
      assignment.rejectedBy = [];
      await assignment.save();
    } else {
      return res.status(400).json({ message: "Assignment is no longer open for broadcast" });
    }

    const io = req.app.get("io");
    if (io && availableBoys.length > 0) {
      emitAssignmentToDeliveryBoys(io, assignment, order, shopOrder, availableBoys);
    }

    return res.status(200).json({
      message:
        availableBoys.length > 0
          ? `Order broadcasted to ${availableBoys.length} available delivery partner(s)`
          : "No available delivery partners found right now",
      availableBoys: availableBoys.map((b) => ({
        id: b._id,
        fullName: b.fullName,
        mobile: b.mobile,
      })),
    });
  } catch (error) {
    console.error("rebroadcastAssignment error:", error);
    return res.status(500).json({ message: `rebroadcast error ${error.message || error}` });
  }
};

export const getDeliveryBoyAssignment = async (req, res) => {
  try {
    const deliveryBoyId = req.userId;
    const deliveryUser = await User.findById(deliveryBoyId).select("role isAvailable");
    if (!deliveryUser || deliveryUser.role !== "deliveryboy") {
      return res.status(403).json({ message: "Only delivery partners can access assignments" });
    }

    const assignments = await DeliveryAssignment.find({
      $or: [
        { brodcastedTo: deliveryBoyId },
        { brodcastedTo: { $size: 0 } },
      ],
      rejectedBy: { $ne: deliveryBoyId },
      status: "brodcasted",
    })
      .sort({ createdAt: -1 })
      .populate({
        path: "order",
        populate: [{ path: "user", select: "fullName mobile email" }],
      })
      .populate("shop", "name address city state location");

    const formatted = assignments
      .filter((a) => {
        if (!a.order || !a.shop) return false;
        const matchedShopOrder = a.order.shopOrders.find(
          (so) => String(so._id) === String(a.shopOrderId)
        );
        return (
          matchedShopOrder &&
          !["delivered", "cancelled"].includes(matchedShopOrder.status) &&
          !matchedShopOrder.assignedDeliveryBoy
        );
      })
      .map((a) => {
        const matchedShopOrder = a.order.shopOrders.find(
          (so) => String(so._id) === String(a.shopOrderId)
        );
        return {
          assignmentId: a._id,
          orderId: a.order._id,
          shopOrderId: a.shopOrderId,
          shopName: a.shop.name,
          shopAddress: `${a.shop.address}${a.shop.city ? `, ${a.shop.city}` : ""}`,
          shopLocation: a.shop.location || null,
          customerName: a.order.user?.fullName || "Customer",
          customerMobile: a.order.user?.mobile || "",
          deliveryAddress: a.order.deliveryAddress,
          items: matchedShopOrder?.shopOrderItems || [],
          subtotal: matchedShopOrder?.subtotal || 0,
          totalAmount: a.order.totalAmount,
          paymentMethod: a.order.paymentMethod,
          payment: a.order.payment,
          status: matchedShopOrder?.status || "accepted",
          estimatedDeliveryTime: matchedShopOrder?.estimatedDeliveryTime || null,
          createdAt: a.createdAt,
        };
      });

    return res.status(200).json(formatted);
  } catch (error) {
    return res.status(500).json({ message: `get assignment error ${error.message || error}` });
  }
};

export const acceptOrder = async (req, res) => {
  try {
    const { assignmentId } = req.params;

    const deliveryUser = await User.findById(req.userId).select("role isAvailable");
    if (!deliveryUser || deliveryUser.role !== "deliveryboy") {
      return res.status(403).json({ message: "Only delivery partners can accept assignments" });
    }

    // Check if delivery boy already has an active non-delivered, non-cancelled order
    const existingActiveAssignments = await DeliveryAssignment.find({
      assignedTo: req.userId,
      status: "assigned",
    }).populate("order", "shopOrders");

    for (const active of existingActiveAssignments) {
      const activeShopOrder = active.order?.shopOrders?.find(
        (so) => String(so._id) === String(active.shopOrderId)
      );
      if (!activeShopOrder || ["delivered", "cancelled"].includes(activeShopOrder.status)) {
        // Clean up stale assignment status
        active.status = activeShopOrder?.status === "cancelled" ? "cancelled" : "completed";
        await active.save();
      } else {
        return res
          .status(400)
          .json({ message: "You are already assigned to another active order" });
      }
    }

    // Atomic transition prevents race condition where two delivery boys accept the same order
    const assignment = await DeliveryAssignment.findOneAndUpdate(
      {
        _id: assignmentId,
        status: "brodcasted",
        rejectedBy: { $ne: req.userId },
      },
      {
        assignedTo: req.userId,
        status: "assigned",
        acceptedAt: new Date(),
      },
      { new: true }
    );

    if (!assignment) {
      const existing = await DeliveryAssignment.findById(assignmentId);
      if (existing) {
        if (existing.status === "cancelled") {
          return res.status(400).json({ message: "This order was cancelled" });
        }
        return res
          .status(400)
          .json({ message: "Order has already been accepted by another delivery partner" });
      }
      return res.status(404).json({ message: "Assignment not found" });
    }

    const order = await Order.findById(assignment.order);
    if (!order) {
      await DeliveryAssignment.findByIdAndUpdate(assignment._id, { status: "cancelled" });
      return res.status(404).json({ message: "Order not found" });
    }

    const shopOrder = order.shopOrders.find(
      (so) => String(so._id) === String(assignment.shopOrderId)
    );
    if (!shopOrder) {
      await DeliveryAssignment.findByIdAndUpdate(assignment._id, { status: "cancelled" });
      return res.status(404).json({ message: "ShopOrder not found" });
    }

    if (["cancelled", "delivered"].includes(shopOrder.status)) {
      await DeliveryAssignment.findByIdAndUpdate(assignment._id, {
        status: shopOrder.status === "cancelled" ? "cancelled" : "completed",
      });
      return res.status(400).json({ message: `Order is already ${shopOrder.status}` });
    }

    shopOrder.assignedDeliveryBoy = req.userId;
    shopOrder.acceptedAt = shopOrder.acceptedAt || new Date();
    if (!shopOrder.estimatedDeliveryTime) {
      shopOrder.estimatedDeliveryTime = new Date(
        Date.now() + INITIAL_ESTIMATED_DELIVERY_MINUTES * 60 * 1000
      );
    }
    if (["pending", "preparing", "accepted"].includes(shopOrder.status)) {
      shopOrder.status = "assigned";
      pushStatusHistory(shopOrder, "assigned", "Accepted by delivery partner");
    }

    await order.save();
    await order.populate("shopOrders.shop", "name address city state location");
    await order.populate("shopOrders.assignedDeliveryBoy", "fullName email mobile location socketId");
    await order.populate("shopOrders.owner", "fullName socketId");
    await order.populate("user", "fullName email mobile socketId");

    const populatedShopOrder = order.shopOrders.find(
      (so) => String(so._id) === String(assignment.shopOrderId)
    );
    const io = req.app.get("io");

    if (io && populatedShopOrder) {
      const payload = {
        orderId: String(order._id),
        shopId: String(populatedShopOrder.shop?._id || populatedShopOrder.shop),
        shopOrderId: String(populatedShopOrder._id),
        status: populatedShopOrder.status,
        userId: String(order.user?._id || order.user),
        estimatedDeliveryTime: populatedShopOrder.estimatedDeliveryTime,
        assignedDeliveryBoy: populatedShopOrder.assignedDeliveryBoy,
        statusHistory: populatedShopOrder.statusHistory || [],
      };

      emitOrderStatusUpdate(io, order, populatedShopOrder);

      emitToUser(io, order.user?._id || order.user, order.user?.socketId, "order:accepted", payload);
      io.to(`order:${String(order._id)}`).emit("order:accepted", payload);

      const ownerId = populatedShopOrder.owner?._id || populatedShopOrder.owner;
      emitToUser(io, ownerId, populatedShopOrder.owner?.socketId, "order:accepted", payload);

      // Notify other delivery boys so it disappears immediately from their available list
      if (Array.isArray(assignment.brodcastedTo)) {
        assignment.brodcastedTo.forEach((boyId) => {
          if (String(boyId) !== String(req.userId)) {
            emitToUser(io, boyId, null, "assignment:taken", {
              assignmentId: String(assignment._id),
              orderId: String(order._id),
            });
          }
        });
      }
    }

    return res.status(200).json({
      message: "Order accepted successfully",
      assignmentId: assignment._id,
      orderId: order._id,
    });
  } catch (error) {
    console.error("acceptOrder error:", error);
    return res.status(500).json({ message: `accept order error ${error.message || error}` });
  }
};

export const rejectOrder = async (req, res) => {
  try {
    const { assignmentId } = req.params;

    const existing = await DeliveryAssignment.findById(assignmentId).populate({
      path: "order",
      select: "shopOrders",
    });
    if (!existing) {
      return res.status(404).json({ message: "Assignment not found" });
    }
    if (existing.status !== "brodcasted") {
      return res.status(400).json({ message: "Order is no longer available to reject" });
    }

    const assignment = await DeliveryAssignment.findByIdAndUpdate(
      assignmentId,
      { $addToSet: { rejectedBy: req.userId } },
      { new: true }
    );

    const io = req.app.get("io");
    if (io) {
      emitToUser(io, req.userId, null, "order:rejected", {
        assignmentId: String(assignment._id),
        orderId: String(assignment.order),
      });

      const shopOrder = existing.order?.shopOrders?.find(
        (so) => String(so._id) === String(existing.shopOrderId)
      );
      const broadcastedCount = assignment.brodcastedTo?.length || 0;
      const rejectedCount = assignment.rejectedBy?.length || 0;
      if (shopOrder?.owner && broadcastedCount > 0 && rejectedCount >= broadcastedCount) {
        emitToUser(io, shopOrder.owner, null, "order:rejected", {
          assignmentId: String(assignment._id),
          orderId: String(assignment.order),
          shopOrderId: String(existing.shopOrderId),
          allRejected: true,
          message: "All notified delivery partners declined this order. You can retry finding a partner.",
        });
      }
    }

    return res.status(200).json({
      message: "Order rejected",
      assignmentId: assignment._id,
    });
  } catch (error) {
    return res.status(500).json({ message: `reject order error ${error.message || error}` });
  }
};

export const updateDeliveryStatus = async (req, res) => {
  try {
    const { orderId, shopOrderId } = req.params;
    const { status, delayMinutes } = req.body;

    const order = await Order.findById(orderId)
      .populate("user", "fullName email mobile socketId")
      .populate("shopOrders.shop", "name address city state location")
      .populate("shopOrders.owner", "fullName socketId")
      .populate("shopOrders.assignedDeliveryBoy", "fullName email mobile location socketId");

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const shopOrder = order.shopOrders.id(shopOrderId);
    if (!shopOrder) {
      return res.status(404).json({ message: "ShopOrder not found" });
    }

    if (
      String(shopOrder.assignedDeliveryBoy?._id || shopOrder.assignedDeliveryBoy) !==
      String(req.userId)
    ) {
      return res.status(403).json({ message: "You are not assigned to this order" });
    }

    if (["delivered", "cancelled"].includes(shopOrder.status)) {
      return res.status(400).json({ message: `Order is already ${shopOrder.status}` });
    }

    let generatedOtpNow = false;

    if (status) {
      const allowedDeliveryStatuses = ["picked up", "out of delivery"];
      if (!allowedDeliveryStatuses.includes(status)) {
        return res.status(400).json({
          message:
            status === "delivered"
              ? "Delivery completion requires customer OTP verification"
              : "Invalid delivery status update",
        });
      }

      if (
        status === "picked up" &&
        !["accepted", "assigned"].includes(shopOrder.status)
      ) {
        return res
          .status(400)
          .json({ message: `Cannot mark as picked up from '${shopOrder.status}'` });
      }

      if (
        status === "out of delivery" &&
        !["accepted", "assigned", "picked up"].includes(shopOrder.status)
      ) {
        return res
          .status(400)
          .json({ message: `Cannot mark as out of delivery from '${shopOrder.status}'` });
      }

      shopOrder.status = status;
      if (!shopOrder.pickedUpAt) {
        shopOrder.pickedUpAt = new Date();
      }
      pushStatusHistory(
        shopOrder,
        status,
        status === "picked up" ? "Order picked up from restaurant" : "Out for delivery"
      );

      // Auto-generate OTP when order goes out for delivery if none active
      const hasValidOtp =
        Boolean(shopOrder.deliveryOtpHash) &&
        shopOrder.otpExpires &&
        new Date(shopOrder.otpExpires).getTime() > Date.now();
      if (status === "out of delivery" && !hasValidOtp) {
        generatedOtpNow = true;
      }
    }

    if (delayMinutes !== undefined) {
      const parsedDelay = Number(delayMinutes);
      if (!Number.isFinite(parsedDelay) || parsedDelay <= 0 || parsedDelay > 120) {
        return res.status(400).json({ message: "Delay minutes must be between 1 and 120" });
      }
      const baseTime = shopOrder.estimatedDeliveryTime
        ? Math.max(Date.now(), new Date(shopOrder.estimatedDeliveryTime).getTime())
        : Date.now();
      shopOrder.estimatedDeliveryTime = new Date(baseTime + parsedDelay * 60 * 1000);
    }

    const io = req.app.get("io");
    if (generatedOtpNow) {
      await issueOtpForShopOrder(io, order, shopOrder);
    } else {
      await order.save();
    }

    if (io) {
      emitOrderStatusUpdate(io, order, shopOrder, {
        otpSent: Boolean(shopOrder.deliveryOtpHash),
        otpExpires: shopOrder.otpExpires ? shopOrder.otpExpires.toISOString() : null,
      });
    }

    return res.status(200).json({
      message: delayMinutes
        ? `Estimated delivery time updated (+${Number(delayMinutes)} min)`
        : "Delivery status updated",
      shopOrder: sanitizeShopOrderForRole(shopOrder, false),
    });
  } catch (error) {
    console.error("updateDeliveryStatus error:", error);
    return res
      .status(500)
      .json({ message: `update delivery status error ${error.message || error}` });
  }
};

export const cancelOrder = async (req, res) => {
  try {
    const { orderId, shopOrderId } = req.params;
    const { reason } = req.body || {};

    const order = await Order.findById(orderId)
      .populate("user", "fullName email mobile socketId")
      .populate("shopOrders.shop", "name address city state location")
      .populate("shopOrders.owner", "fullName socketId")
      .populate("shopOrders.assignedDeliveryBoy", "fullName mobile socketId");

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const shopOrder = shopOrderId
      ? order.shopOrders.id(shopOrderId)
      : order.shopOrders[0];

    if (!shopOrder) {
      return res.status(404).json({ message: "ShopOrder not found" });
    }

    const isCustomer = String(order.user?._id || order.user) === String(req.userId);
    const isOwner = String(shopOrder.owner?._id || shopOrder.owner) === String(req.userId);

    if (!isCustomer && !isOwner) {
      return res.status(403).json({ message: "Not authorized to cancel this order" });
    }

    if (["delivered", "cancelled"].includes(shopOrder.status)) {
      return res.status(400).json({ message: `Order is already ${shopOrder.status}` });
    }

    if (isCustomer && ["picked up", "out of delivery"].includes(shopOrder.status)) {
      return res.status(400).json({
        message: "Order has already been picked up and cannot be cancelled",
      });
    }

    shopOrder.status = "cancelled";
    shopOrder.cancelledAt = new Date();
    shopOrder.cancelledBy = isOwner ? "owner" : "customer";
    shopOrder.cancellationReason =
      reason || (isOwner ? "Cancelled by restaurant" : "Cancelled by customer");
    shopOrder.deliveryOtpHash = null;
    shopOrder.deliveryOtpEncrypted = null;
    shopOrder.otpExpires = null;
    shopOrder.otpAttempts = 0;

    pushStatusHistory(shopOrder, "cancelled", shopOrder.cancellationReason);
    await order.save();

    let cancelledAssignment = null;
    if (shopOrder.assignment) {
      cancelledAssignment = await DeliveryAssignment.findByIdAndUpdate(
        shopOrder.assignment,
        { status: "cancelled", cancelledAt: new Date() },
        { new: true }
      );
    }

    const io = req.app.get("io");
    if (io) {
      const cancelPayload = {
        orderId: String(order._id),
        shopId: String(shopOrder.shop?._id || shopOrder.shop),
        shopOrderId: String(shopOrder._id),
        assignmentId: cancelledAssignment ? String(cancelledAssignment._id) : null,
        status: "cancelled",
        cancelledAt: shopOrder.cancelledAt,
        cancelledBy: shopOrder.cancelledBy,
        cancellationReason: shopOrder.cancellationReason,
        userId: String(order.user?._id || order.user),
      };

      emitOrderStatusUpdate(io, order, shopOrder);
      emitToUser(io, order.user?._id || order.user, order.user?.socketId, "order:cancelled", cancelPayload);
      emitToUser(
        io,
        shopOrder.owner?._id || shopOrder.owner,
        shopOrder.owner?.socketId,
        "order:cancelled",
        cancelPayload
      );
      io.to(`order:${String(order._id)}`).emit("order:cancelled", cancelPayload);

      if (shopOrder.assignedDeliveryBoy) {
        emitToUser(
          io,
          shopOrder.assignedDeliveryBoy._id || shopOrder.assignedDeliveryBoy,
          shopOrder.assignedDeliveryBoy.socketId,
          "order:cancelled",
          cancelPayload
        );
      }

      if (cancelledAssignment?.brodcastedTo?.length) {
        cancelledAssignment.brodcastedTo.forEach((boyId) => {
          emitToUser(io, boyId, null, "order:cancelled", cancelPayload);
        });
      }
    }

    return res.status(200).json({
      message: "Order cancelled successfully",
      order: sanitizeOrderForViewer(order, req.userId),
    });
  } catch (error) {
    console.error("cancelOrder error:", error);
    return res.status(500).json({ message: `cancel order error ${error.message || error}` });
  }
};

export const getCurrentOrder = async (req, res) => {
  try {
    const assignment = await DeliveryAssignment.findOne({
      assignedTo: req.userId,
      status: "assigned",
    })
      .populate("shop", "name address city state location")
      .populate("assignedTo", "fullName email mobile location isAvailable")
      .populate({
        path: "order",
        populate: [
          { path: "user", select: "fullName email mobile" },
          { path: "shopOrders.shop", select: "name address city state location" },
          { path: "shopOrders.shopOrderItems.item", select: "name image price" },
        ],
      });

    if (!assignment || !assignment.order) {
      return res.status(200).json(null);
    }

    const rawShopOrder = assignment.order.shopOrders.find(
      (so) => String(so._id) === String(assignment.shopOrderId)
    );

    if (!rawShopOrder || ["delivered", "cancelled"].includes(rawShopOrder.status)) {
      assignment.status = rawShopOrder?.status === "cancelled" ? "cancelled" : "completed";
      await assignment.save();
      return res.status(200).json(null);
    }

    const shopOrder = sanitizeShopOrderForRole(rawShopOrder, false);

    let deliveryBoyLocation = { lat: null, lng: null };
    if (assignment.assignedTo?.location?.coordinates?.length === 2) {
      const lng = assignment.assignedTo.location.coordinates[0];
      const lat = assignment.assignedTo.location.coordinates[1];
      if (isValidCoordinatePair(lat, lng)) {
        deliveryBoyLocation = { lat, lng };
      }
    }

    let customerLocation = { lat: null, lng: null };
    if (
      assignment.order.deliveryAddress &&
      isValidCoordinatePair(
        assignment.order.deliveryAddress.latitude,
        assignment.order.deliveryAddress.longitude
      )
    ) {
      customerLocation = {
        lat: assignment.order.deliveryAddress.latitude,
        lng: assignment.order.deliveryAddress.longitude,
      };
    }

    let shopLocation = { lat: null, lng: null };
    if (
      assignment.shop?.location &&
      isValidCoordinatePair(
        assignment.shop.location.latitude,
        assignment.shop.location.longitude
      )
    ) {
      shopLocation = {
        lat: assignment.shop.location.latitude,
        lng: assignment.shop.location.longitude,
      };
    }

    return res.status(200).json({
      _id: assignment.order._id,
      assignmentId: assignment._id,
      user: assignment.order.user,
      shop: assignment.shop,
      shopOrder,
      deliveryAddress: assignment.order.deliveryAddress,
      deliveryBoyLocation,
      shopLocation,
      customerLocation,
      estimatedDeliveryTime: shopOrder.estimatedDeliveryTime || null,
      paymentMethod: assignment.order.paymentMethod,
      totalAmount: assignment.order.totalAmount,
      payment: assignment.order.payment,
    });
  } catch (error) {
    console.error("getCurrentOrder error:", error);
    return res.status(500).json({ message: `current order error ${error.message || error}` });
  }
};

export const getDeliveryBoyOrders = async (req, res) => {
  try {
    const assignments = await DeliveryAssignment.find({
      assignedTo: req.userId,
      status: { $in: ["assigned", "completed", "cancelled"] },
    })
      .sort({ updatedAt: -1 })
      .populate("shop", "name address city state location")
      .populate({
        path: "order",
        populate: [
          { path: "user", select: "fullName email mobile" },
          { path: "shopOrders.shopOrderItems.item", select: "name image price" },
        ],
      });

    const formatted = assignments
      .filter((a) => a.order && a.shop)
      .map((a) => {
        const rawShopOrder = a.order.shopOrders.find(
          (so) => String(so._id) === String(a.shopOrderId)
        );
        return {
          assignmentId: a._id,
          assignmentStatus: a.status,
          orderId: a.order._id,
          shopOrderId: a.shopOrderId,
          shop: a.shop,
          user: a.order.user,
          deliveryAddress: a.order.deliveryAddress,
          items: rawShopOrder?.shopOrderItems || [],
          subtotal: rawShopOrder?.subtotal || 0,
          totalAmount: a.order.totalAmount,
          status: rawShopOrder?.status || a.status,
          paymentMethod: a.order.paymentMethod,
          payment: a.order.payment,
          estimatedDeliveryTime: rawShopOrder?.estimatedDeliveryTime || null,
          acceptedAt: a.acceptedAt,
          pickedUpAt: rawShopOrder?.pickedUpAt || null,
          deliveredAt: rawShopOrder?.deliveredAt || null,
          cancelledAt: rawShopOrder?.cancelledAt || null,
          createdAt: a.order.createdAt,
        };
      });

    return res.status(200).json(formatted);
  } catch (error) {
    console.error("getDeliveryBoyOrders error:", error);
    return res.status(500).json({ message: `get delivery orders error ${error.message || error}` });
  }
};

export const getOrderById = async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await Order.findById(orderId)
      .populate("user", "fullName email mobile")
      .populate({
        path: "shopOrders.shop",
        model: "Shop",
      })
      .populate({
        path: "shopOrders.assignedDeliveryBoy",
        model: "User",
        select: "fullName email mobile location",
      })
      .populate({
        path: "shopOrders.shopOrderItems.item",
        model: "Item",
      })
      .lean();

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const viewerId = String(req.userId);
    const isCustomer = String(order.user?._id || order.user) === viewerId;
    const isOwner = order.shopOrders?.some(
      (so) => String(so.owner?._id || so.owner) === viewerId
    );
    const isAssignedBoy = order.shopOrders?.some(
      (so) =>
        so.assignedDeliveryBoy &&
        String(so.assignedDeliveryBoy?._id || so.assignedDeliveryBoy) === viewerId
    );

    if (!isCustomer && !isOwner && !isAssignedBoy) {
      return res.status(403).json({ message: "Not authorized to view this order" });
    }

    return res.status(200).json(sanitizeOrderForViewer(order, req.userId));
  } catch (error) {
    return res.status(500).json({ message: `get order error ${error.message || error}` });
  }
};

export const sendDeliveryOtp = async (req, res) => {
  try {
    const { orderId, shopOrderId } = req.body;
    if (!orderId || !shopOrderId) {
      return res.status(400).json({ message: "orderId and shopOrderId are required" });
    }

    const order = await Order.findById(orderId)
      .populate("user", "fullName email mobile socketId")
      .populate("shopOrders.shop", "name address city state location")
      .populate("shopOrders.owner", "fullName socketId")
      .populate("shopOrders.assignedDeliveryBoy", "fullName mobile socketId");

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const shopOrder = order.shopOrders.id(shopOrderId);
    if (!shopOrder) {
      return res.status(404).json({ message: "ShopOrder not found" });
    }

    if (["delivered", "cancelled"].includes(shopOrder.status)) {
      return res.status(400).json({ message: `Order is already ${shopOrder.status}` });
    }

    if (!["assigned", "picked up", "out of delivery"].includes(shopOrder.status)) {
      return res.status(400).json({
        message: "Order must be assigned or picked up before generating a delivery OTP",
      });
    }

    const assignedId = String(
      shopOrder.assignedDeliveryBoy?._id || shopOrder.assignedDeliveryBoy || ""
    );
    const ownerId = String(shopOrder.owner?._id || shopOrder.owner || "");
    if (assignedId !== String(req.userId) && ownerId !== String(req.userId)) {
      return res
        .status(403)
        .json({ message: "Only the assigned delivery partner can generate delivery OTP" });
    }

    // Enforce resend cooldown
    if (shopOrder.otpLastSentAt) {
      const elapsedSeconds = Math.floor(
        (Date.now() - new Date(shopOrder.otpLastSentAt).getTime()) / 1000
      );
      if (elapsedSeconds < OTP_RESEND_COOLDOWN_SECONDS) {
        const retryAfter = OTP_RESEND_COOLDOWN_SECONDS - elapsedSeconds;
        return res.status(429).json({
          message: `Please wait ${retryAfter}s before requesting a new OTP`,
          retryAfter,
        });
      }
    }

    const io = req.app.get("io");
    const { otpExpires } = await issueOtpForShopOrder(io, order, shopOrder);

    if (io) {
      emitOrderStatusUpdate(io, order, shopOrder, {
        otpSent: true,
        otpExpires: otpExpires.toISOString(),
      });
    }

    return res.status(200).json({
      message: `OTP sent successfully to ${order?.user?.fullName || "customer"}`,
      otpExpires: otpExpires.toISOString(),
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    });
  } catch (error) {
    console.error("sendDeliveryOtp error:", error);
    return res.status(500).json({ message: `delivery otp error ${error.message || error}` });
  }
};

export const verifyDeliveryOtp = async (req, res) => {
  try {
    const { orderId, shopOrderId, otp } = req.body;
    if (!orderId || !shopOrderId || !otp) {
      return res.status(400).json({ message: "orderId, shopOrderId, and OTP are required" });
    }

    const order = await Order.findById(orderId)
      .populate("user", "fullName email mobile socketId")
      .populate("shopOrders.shop", "name address city state location")
      .populate("shopOrders.owner", "fullName socketId")
      .populate("shopOrders.assignedDeliveryBoy", "fullName mobile location socketId");

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const shopOrder = order.shopOrders.id(shopOrderId);
    if (!shopOrder) {
      return res.status(404).json({ message: "ShopOrder not found" });
    }

    if (
      String(shopOrder.assignedDeliveryBoy?._id || shopOrder.assignedDeliveryBoy) !==
      String(req.userId)
    ) {
      return res
        .status(403)
        .json({ message: "Only the assigned delivery partner can verify this OTP" });
    }

    if (shopOrder.status === "delivered") {
      return res
        .status(400)
        .json({ message: "Order is already delivered. OTP cannot be reused." });
    }

    if (shopOrder.status === "cancelled") {
      return res.status(400).json({ message: "Cannot complete a cancelled order." });
    }

    if (!shopOrder.deliveryOtpHash || !shopOrder.otpExpires) {
      return res
        .status(400)
        .json({ message: "No active OTP found. Please generate a new OTP first." });
    }

    if (new Date(shopOrder.otpExpires).getTime() < Date.now()) {
      shopOrder.deliveryOtpHash = null;
      shopOrder.deliveryOtpEncrypted = null;
      shopOrder.otpExpires = null;
      shopOrder.otpAttempts = 0;
      await order.save();
      return res
        .status(400)
        .json({ message: "OTP has expired. Please send a new OTP to the customer." });
    }

    if ((shopOrder.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      shopOrder.deliveryOtpHash = null;
      shopOrder.deliveryOtpEncrypted = null;
      shopOrder.otpExpires = null;
      await order.save();
      return res.status(429).json({
        message: "Too many incorrect OTP attempts. Please send a new OTP to the customer.",
      });
    }

    const isOtpValid = verifyOtpHash(
      otp,
      shopOrder.deliveryOtpHash,
      order._id,
      shopOrder._id
    );

    if (!isOtpValid) {
      shopOrder.otpAttempts = (shopOrder.otpAttempts || 0) + 1;
      const attemptsRemaining = Math.max(0, MAX_OTP_ATTEMPTS - shopOrder.otpAttempts);
      if (attemptsRemaining === 0) {
        // Invalidate OTP once max attempts reached
        shopOrder.deliveryOtpHash = null;
        shopOrder.deliveryOtpEncrypted = null;
        shopOrder.otpExpires = null;
      }
      await order.save();
      return res.status(400).json({
        message:
          attemptsRemaining > 0
            ? `Incorrect OTP. ${attemptsRemaining} attempt(s) remaining.`
            : "Maximum incorrect attempts reached. Please send a new OTP to the customer.",
        attemptsRemaining,
      });
    }

    // Valid OTP: complete delivery and invalidate OTP so it cannot be reused
    shopOrder.status = "delivered";
    shopOrder.deliveredAt = new Date();
    shopOrder.deliveryOtpHash = null;
    shopOrder.deliveryOtpEncrypted = null;
    shopOrder.otpExpires = null;
    shopOrder.otpAttempts = 0;
    shopOrder.otpLastSentAt = null;
    if (order.paymentMethod === "cod") {
      order.payment = true;
    }
    pushStatusHistory(shopOrder, "delivered", "Order delivered and verified via OTP");
    await order.save();

    await DeliveryAssignment.findOneAndUpdate(
      {
        shopOrderId: shopOrder._id,
        order: order._id,
        assignedTo: req.userId,
      },
      {
        status: "completed",
      }
    );

    const io = req.app.get("io");
    if (io) {
      const payload = {
        orderId: String(order._id),
        shopId: String(shopOrder.shop?._id || shopOrder.shop),
        shopOrderId: String(shopOrder._id),
        status: "delivered",
        deliveredAt: shopOrder.deliveredAt,
        userId: String(order.user?._id || order.user),
        estimatedDeliveryTime: shopOrder.estimatedDeliveryTime,
        assignedDeliveryBoy: shopOrder.assignedDeliveryBoy,
        statusHistory: shopOrder.statusHistory || [],
      };

      emitOrderStatusUpdate(io, order, shopOrder);

      emitToUser(
        io,
        order.user?._id || order.user,
        order.user?.socketId,
        "delivery:otpVerified",
        payload
      );
      emitToUser(
        io,
        order.user?._id || order.user,
        order.user?.socketId,
        "delivery:completed",
        payload
      );
      io.to(`order:${String(order._id)}`).emit("delivery:otpVerified", payload);
      io.to(`order:${String(order._id)}`).emit("delivery:completed", payload);

      const ownerId = shopOrder.owner?._id || shopOrder.owner;
      emitToUser(io, ownerId, shopOrder.owner?.socketId, "delivery:otpVerified", payload);
      emitToUser(io, ownerId, shopOrder.owner?.socketId, "delivery:completed", payload);

      emitToUser(io, req.userId, null, "delivery:completed", payload);
    }

    return res.status(200).json({
      message: "Order Delivered Successfully",
      order: sanitizeOrderForViewer(order, req.userId),
    });
  } catch (error) {
    console.error("verifyDeliveryOtp error:", error);
    return res
      .status(500)
      .json({ message: `verify delivery otp error ${error.message || error}` });
  }
};
