export const ORDER_TIMELINE_STEPS = [
  { key: "pending", label: "Order Placed" },
  { key: "accepted", label: "Accepted" },
  { key: "assigned", label: "Assigned to Delivery Boy" },
  { key: "picked up", label: "Picked Up" },
  { key: "out of delivery", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];

export const STATUS_LABELS = {
  pending: "Order Placed",
  preparing: "Preparing",
  accepted: "Accepted by Restaurant",
  assigned: "Assigned to Delivery Boy",
  "picked up": "Picked Up",
  "out of delivery": "Out for Delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const STATUS_BADGE_CLASSES = {
  pending: "bg-gray-100 text-gray-800 border-gray-300",
  preparing: "bg-amber-100 text-amber-800 border-amber-300",
  accepted: "bg-blue-100 text-blue-800 border-blue-300",
  assigned: "bg-indigo-100 text-indigo-800 border-indigo-300",
  "picked up": "bg-purple-100 text-purple-800 border-purple-300",
  "out of delivery": "bg-orange-100 text-orange-800 border-orange-300",
  delivered: "bg-green-100 text-green-800 border-green-300",
  cancelled: "bg-red-100 text-red-800 border-red-300",
};

export const formatOrderStatus = (status) => {
  if (!status) return "Pending";
  return STATUS_LABELS[status] || status;
};

export const getStatusStepIndex = (status) => {
  if (status === "preparing") return 1;
  const idx = ORDER_TIMELINE_STEPS.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
};

export const isValidCoordinate = (lat, lng) => {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return false;
  if (Math.abs(numLat) > 90 || Math.abs(numLng) > 180) return false;
  if (numLat === 0 && numLng === 0) return false;
  return true;
};

export const getRemainingTimeInfo = (estimatedDeliveryTime, nowMs = Date.now()) => {
  if (!estimatedDeliveryTime) {
    return { totalSeconds: 0, minutes: 0, seconds: 0, formatted: "20:00", isOverdue: false };
  }
  const targetMs = new Date(estimatedDeliveryTime).getTime();
  if (!Number.isFinite(targetMs)) {
    return { totalSeconds: 0, minutes: 0, seconds: 0, formatted: "20:00", isOverdue: false };
  }
  const diffMs = Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.floor(diffMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const formatted = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return {
    totalSeconds,
    minutes,
    seconds,
    formatted,
    isOverdue: targetMs <= nowMs,
  };
};
