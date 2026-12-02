import { User } from "../models/user.model.js";
import {
  broadcastDeliveryBoyLocation,
  emitToUser,
  isValidCoordinatePair,
} from "../socket.js";

export const getCurrentUser = async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(400).json({ message: "userId not found" });
    }
    const user = await User.findById(userId).select("-password -resetOtp -otpExpires");
    if (!user) {
      return res.status(404).json({ message: "user not found" });
    }
    return res.status(200).json(user);
  } catch (error) {
    return res.status(500).json({ message: `get current user error ${error.message || error}` });
  }
};

export const updateUserLocation = async (req, res) => {
  try {
    const { lat, lng } = req.body;
    const numLat = Number(lat);
    const numLng = Number(lng);

    if (!isValidCoordinatePair(numLat, numLng)) {
      return res.status(400).json({ message: "Valid non-zero latitude and longitude are required" });
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      {
        location: {
          type: "Point",
          coordinates: [numLng, numLat],
        },
      },
      { new: true }
    ).select("-password -resetOtp -otpExpires");

    if (!user) {
      return res.status(404).json({ message: "user not found" });
    }

    if (user.role === "deliveryboy") {
      const io = req.app.get("io");
      await broadcastDeliveryBoyLocation(io, req.userId, numLat, numLng);
    }

    return res.status(200).json({
      message: "location updated",
      location: user.location,
    });
  } catch (error) {
    return res.status(500).json({ message: `update location error ${error.message || error}` });
  }
};

export const updateDeliveryAvailability = async (req, res) => {
  try {
    const { isAvailable } = req.body;
    const existingUser = await User.findById(req.userId);
    if (!existingUser) {
      return res.status(404).json({ message: "User not found" });
    }
    if (existingUser.role !== "deliveryboy") {
      return res.status(403).json({ message: "Only delivery partners can update availability" });
    }

    const nextAvailable =
      typeof isAvailable === "boolean" ? isAvailable : !existingUser.isAvailable;

    existingUser.isAvailable = nextAvailable;
    await existingUser.save();

    const sanitizedUser = await User.findById(req.userId).select("-password -resetOtp -otpExpires");

    const io = req.app.get("io");
    if (io) {
      emitToUser(io, req.userId, existingUser.socketId, "delivery:availabilityUpdated", {
        userId: String(req.userId),
        isAvailable: nextAvailable,
      });
    }

    return res.status(200).json({
      message: nextAvailable ? "You are now available for deliveries" : "You are now marked unavailable",
      isAvailable: nextAvailable,
      user: sanitizedUser,
    });
  } catch (error) {
    return res.status(500).json({ message: `update availability error ${error.message || error}` });
  }
};
