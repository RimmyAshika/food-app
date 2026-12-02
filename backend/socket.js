import jwt from "jsonwebtoken";
import { User } from "./models/user.model.js";
import Order from "./models/order.model.js";
import DeliveryAssignment from "./models/deliveryAssignment.model.js";

const parseCookies = (cookieHeader = "") => {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return cookies;
  cookieHeader.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  });
  return cookies;
};

export const isValidCoordinatePair = (lat, lng) => {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return false;
  if (Math.abs(numLat) > 90 || Math.abs(numLng) > 180) return false;
  // Treat [0, 0] default placeholder coordinates as invalid
  if (numLat === 0 && numLng === 0) return false;
  return true;
};

/**
 * Emits an event reliably to a user's personal Socket.IO room,
 * falling back to their stored socketId only if valid and connected.
 */
export const emitToUser = (io, userId, socketId, event, payload) => {
  if (!io || !userId) return;
  const roomName = `user:${String(userId)}`;
  const room = io.sockets.adapter.rooms.get(roomName);
  if (room && room.size > 0) {
    io.to(roomName).emit(event, payload);
  } else if (socketId && io.sockets.sockets.has(socketId)) {
    io.to(socketId).emit(event, payload);
  }
};

/**
 * Broadcasts a delivery boy's updated location to active assigned order customers, owners, and order rooms.
 */
export const broadcastDeliveryBoyLocation = async (io, deliveryBoyId, lat, lng) => {
  if (!io || !deliveryBoyId) return;
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!isValidCoordinatePair(numLat, numLng)) return;

  try {
    const activeAssignments = await DeliveryAssignment.find({
      assignedTo: deliveryBoyId,
      status: "assigned",
    }).populate("order", "user shopOrders");

    for (const assignment of activeAssignments) {
      const order = assignment.order;
      if (!order) continue;

      const matchedShopOrder = order.shopOrders?.find(
        (so) => String(so._id) === String(assignment.shopOrderId)
      );
      if (!matchedShopOrder || ["delivered", "cancelled"].includes(matchedShopOrder.status)) {
        continue;
      }

      const payload = {
        orderId: String(order._id),
        shopOrderId: String(assignment.shopOrderId),
        deliveryBoyId: String(deliveryBoyId),
        location: {
          lat: numLat,
          lng: numLng,
        },
        updatedAt: new Date().toISOString(),
      };

      io.to(`order:${String(order._id)}`).emit("delivery:locationUpdated", payload);
      if (order.user) {
        emitToUser(io, order.user, null, "delivery:locationUpdated", payload);
      }
      if (matchedShopOrder.owner) {
        emitToUser(io, matchedShopOrder.owner, null, "delivery:locationUpdated", payload);
      }
    }
  } catch (error) {
    console.log("broadcastDeliveryBoyLocation error:", error.message);
  }
};

export const socketHandler = (io) => {
  // Authenticate every Socket.IO handshake using JWT from cookie or auth payload
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie);
      const token = cookies.token || socket.handshake.auth?.token;
      if (!token) {
        return next(new Error("Authentication required"));
      }
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded?.userId) {
        return next(new Error("Invalid authentication token"));
      }

      const user = await User.findById(decoded.userId).select("_id role fullName isAvailable");
      if (!user) {
        return next(new Error("User not found"));
      }

      socket.userId = String(user._id);
      socket.userRole = user.role;
      return next();
    } catch (error) {
      return next(new Error("Unauthorized socket connection"));
    }
  });

  io.on("connection", async (socket) => {
    const userId = socket.userId;
    const role = socket.userRole;

    try {
      socket.join(`user:${userId}`);
      if (role) {
        socket.join(`role:${role}`);
      }

      await User.findByIdAndUpdate(userId, {
        socketId: socket.id,
        isOnline: true,
      });

      socket.emit("user:registered", {
        userId,
        socketId: socket.id,
        role: role || null,
      });
    } catch (error) {
      console.log("Socket connection setup error:", error.message);
    }

    // Explicit registration handler (never trusts client-supplied userId/role)
    const handleRegister = async () => {
      try {
        socket.join(`user:${userId}`);
        if (role) {
          socket.join(`role:${role}`);
        }
        await User.findByIdAndUpdate(userId, {
          socketId: socket.id,
          isOnline: true,
        });
        socket.emit("user:registered", {
          userId,
          socketId: socket.id,
          role: role || null,
        });
      } catch (error) {
        console.log("Socket user:register error:", error.message);
      }
    };

    socket.on("user:register", handleRegister);

    const handleJoinOrder = async ({ orderId } = {}) => {
      try {
        if (!orderId) return;
        const order = await Order.findById(orderId).select("user shopOrders.owner shopOrders.assignedDeliveryBoy");
        if (!order) return;

        const isCustomer = String(order.user) === userId;
        const isOwner = order.shopOrders?.some((so) => String(so.owner) === userId);
        const isAssignedBoy = order.shopOrders?.some(
          (so) => so.assignedDeliveryBoy && String(so.assignedDeliveryBoy) === userId
        );

        if (!isCustomer && !isOwner && !isAssignedBoy) {
          socket.emit("socket:error", { message: "Not authorized to join this order room" });
          return;
        }

        socket.join(`order:${String(orderId)}`);
      } catch (error) {
        console.log("Socket join-order error:", error.message);
      }
    };

    socket.on("join-order", handleJoinOrder);
    socket.on("order:join", handleJoinOrder);

    const handleLeaveOrder = ({ orderId } = {}) => {
      if (!orderId) return;
      socket.leave(`order:${String(orderId)}`);
    };

    socket.on("leave-order", handleLeaveOrder);
    socket.on("order:leave", handleLeaveOrder);

    const handleLocationUpdate = async ({ lat, lng } = {}) => {
      try {
        if (socket.userRole !== "deliveryboy") return;
        if (!isValidCoordinatePair(lat, lng)) return;

        const numLat = Number(lat);
        const numLng = Number(lng);

        await User.findByIdAndUpdate(userId, {
          location: {
            type: "Point",
            coordinates: [numLng, numLat],
          },
        });

        await broadcastDeliveryBoyLocation(io, userId, numLat, numLng);
      } catch (error) {
        console.log("Socket delivery:locationUpdated error:", error.message);
      }
    };

    socket.on("delivery:locationUpdated", handleLocationUpdate);

    socket.on("disconnect", async () => {
      try {
        // Only mark offline if this socket is still the active socketId for the user
        await User.findOneAndUpdate(
          { _id: userId, socketId: socket.id },
          { isOnline: false, socketId: null }
        );
      } catch (error) {
        console.log("Socket disconnect error:", error.message);
      }
    });
  });
};
