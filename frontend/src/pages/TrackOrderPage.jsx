import axios from "axios";
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { serverUrl } from "../App";
import DeliveryBoyTracking from "../components/DeliveryBoyTracking";
import { IoIosArrowRoundBack } from "react-icons/io";
import {
  ORDER_TIMELINE_STEPS,
  STATUS_BADGE_CLASSES,
  formatOrderStatus,
  getRemainingTimeInfo,
  getStatusStepIndex,
  isValidCoordinate,
} from "../utils/orderHelpers";

function TrackOrderPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { socket, socketConnected, userData } = useSelector((state) => state.user);

  const [currentOrder, setCurrentOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [cancellingShopOrderId, setCancellingShopOrderId] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const handleGetOrder = useCallback(async () => {
    try {
      setErrorMsg("");
      const result = await axios.get(
        `${serverUrl}/api/order/get-order-by-id/${orderId}`,
        { withCredentials: true }
      );
      setCurrentOrder(result.data);
    } catch (error) {
      setErrorMsg(
        error?.response?.data?.message || "Failed to load order tracking details."
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    setLoading(true);
    handleGetOrder();
  }, [handleGetOrder]);

  // 1-second timer tick for live ETA countdown
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Join order room & re-join on reconnect
  useEffect(() => {
    if (!socket || !socketConnected || !orderId) return;
    socket.emit("order:join", { orderId });
    return () => {
      socket.emit("order:leave", { orderId });
    };
  }, [socket, socketConnected, orderId]);

  // Real-time Socket.IO event listeners
  useEffect(() => {
    if (!socket || !orderId) return;

    const patchShopOrder = (shopOrderId, shopId, updater) => {
      setCurrentOrder((prev) => {
        if (!prev || String(prev._id) !== String(orderId)) return prev;
        return {
          ...prev,
          shopOrders: prev.shopOrders?.map((so) => {
            const matches =
              (shopOrderId && String(so._id) === String(shopOrderId)) ||
              (shopId && String(so.shop?._id || so.shop) === String(shopId)) ||
              (!shopOrderId && !shopId);
            return matches ? updater(so) : so;
          }),
        };
      });
    };

    const handleStatusUpdated = (payload) => {
      if (!payload || String(payload.orderId) !== String(orderId)) return;
      patchShopOrder(payload.shopOrderId, payload.shopId, (so) => ({
        ...so,
        status: payload.status || so.status,
        estimatedDeliveryTime:
          payload.estimatedDeliveryTime !== undefined
            ? payload.estimatedDeliveryTime
            : so.estimatedDeliveryTime,
        assignedDeliveryBoy:
          payload.assignedDeliveryBoy !== undefined
            ? payload.assignedDeliveryBoy
            : so.assignedDeliveryBoy,
        deliveredAt:
          payload.deliveredAt !== undefined ? payload.deliveredAt : so.deliveredAt,
        cancelledAt:
          payload.cancelledAt !== undefined ? payload.cancelledAt : so.cancelledAt,
        cancellationReason:
          payload.cancellationReason !== undefined
            ? payload.cancellationReason
            : so.cancellationReason,
        statusHistory:
          payload.statusHistory !== undefined
            ? payload.statusHistory
            : so.statusHistory,
        ...(payload.status === "delivered" || payload.status === "cancelled"
          ? { deliveryOtp: null, otpExpires: null }
          : {}),
      }));
    };

    const handleOrderAccepted = (payload) => {
      if (!payload || String(payload.orderId) !== String(orderId)) return;
      patchShopOrder(payload.shopOrderId, payload.shopId, (so) => ({
        ...so,
        status: payload.status || so.status,
        estimatedDeliveryTime:
          payload.estimatedDeliveryTime || so.estimatedDeliveryTime,
        assignedDeliveryBoy:
          payload.assignedDeliveryBoy || so.assignedDeliveryBoy,
        statusHistory: payload.statusHistory || so.statusHistory,
      }));
    };

    const handleLocationUpdated = (payload) => {
      if (!payload || String(payload.orderId) !== String(orderId)) return;
      const { lat, lng } = payload.location || {};
      if (!isValidCoordinate(lat, lng)) return;
      patchShopOrder(payload.shopOrderId, null, (so) => {
        if (!so.assignedDeliveryBoy) return so;
        return {
          ...so,
          assignedDeliveryBoy: {
            ...so.assignedDeliveryBoy,
            location: {
              type: "Point",
              coordinates: [Number(lng), Number(lat)],
            },
          },
        };
      });
    };

    const handleOtpGenerated = (payload) => {
      if (!payload || String(payload.orderId) !== String(orderId)) return;
      patchShopOrder(payload.shopOrderId, null, (so) => ({
        ...so,
        deliveryOtp: payload.otp,
        otpExpires: payload.otpExpires,
        otpSent: true,
      }));
    };

    const handleDeliveryCompleted = (payload) => {
      if (!payload || String(payload.orderId) !== String(orderId)) return;
      patchShopOrder(payload.shopOrderId, payload.shopId, (so) => ({
        ...so,
        status: "delivered",
        deliveredAt: payload.deliveredAt || new Date().toISOString(),
        deliveryOtp: null,
        otpExpires: null,
        statusHistory: payload.statusHistory || so.statusHistory,
      }));
    };

    const handleOrderCancelled = (payload) => {
      if (!payload || String(payload.orderId) !== String(orderId)) return;
      patchShopOrder(payload.shopOrderId, payload.shopId, (so) => ({
        ...so,
        status: "cancelled",
        cancelledAt: payload.cancelledAt || new Date().toISOString(),
        cancellationReason: payload.cancellationReason || "Order cancelled",
        deliveryOtp: null,
        otpExpires: null,
      }));
    };

    socket.on("order:statusUpdated", handleStatusUpdated);
    socket.on("order:accepted", handleOrderAccepted);
    socket.on("delivery:locationUpdated", handleLocationUpdated);
    socket.on("delivery:otpGenerated", handleOtpGenerated);
    socket.on("delivery:otpVerified", handleDeliveryCompleted);
    socket.on("delivery:completed", handleDeliveryCompleted);
    socket.on("order:cancelled", handleOrderCancelled);

    return () => {
      socket.off("order:statusUpdated", handleStatusUpdated);
      socket.off("order:accepted", handleOrderAccepted);
      socket.off("delivery:locationUpdated", handleLocationUpdated);
      socket.off("delivery:otpGenerated", handleOtpGenerated);
      socket.off("delivery:otpVerified", handleDeliveryCompleted);
      socket.off("delivery:completed", handleDeliveryCompleted);
      socket.off("order:cancelled", handleOrderCancelled);
    };
  }, [socket, orderId]);

  const handleCancelOrder = async (shopOrderId) => {
    setCancellingShopOrderId(shopOrderId);
    setErrorMsg("");
    try {
      const res = await axios.post(
        `${serverUrl}/api/order/cancel-order/${orderId}/${shopOrderId}`,
        { reason: "Cancelled by customer" },
        { withCredentials: true }
      );
      if (res.data?.order) {
        setCurrentOrder(res.data.order);
      }
    } catch (error) {
      setErrorMsg(error?.response?.data?.message || "Failed to cancel order.");
    } finally {
      setCancellingShopOrderId(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 flex flex-col gap-6 pb-12">
      <div className="flex items-center justify-between gap-4 pt-2">
        <div
          className="flex items-center gap-3 cursor-pointer"
          onClick={() => navigate("/my-orders")}
        >
          <IoIosArrowRoundBack size={42} className="text-red-950" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Track Order</h1>
            {currentOrder && (
              <p className="text-xs text-gray-500">
                Order #{String(currentOrder._id).slice(-6)}
              </p>
            )}
          </div>
        </div>

        <span
          className={`text-xs px-3 py-1 rounded-full font-semibold border ${
            socketConnected
              ? "bg-green-50 text-green-700 border-green-300"
              : "bg-amber-50 text-amber-700 border-amber-300"
          }`}
        >
          {socketConnected ? "● Live Updates Active" : "○ Reconnecting..."}
        </span>
      </div>

      {loading && (
        <div className="bg-white p-8 rounded-2xl shadow-md border text-center text-gray-600">
          Loading live order tracking...
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-300 text-red-800 p-4 rounded-xl text-sm">
          {errorMsg}
        </div>
      )}

      {!loading &&
        currentOrder?.shopOrders?.map((shopOrder, index) => {
          const isDelivered = shopOrder.status === "delivered";
          const isCancelled = shopOrder.status === "cancelled";
          const isCustomer =
            String(currentOrder.user?._id || currentOrder.user) ===
            String(userData?._id);
          const canCancel =
            isCustomer &&
            ["pending", "preparing", "accepted"].includes(shopOrder.status);

          const activeStepIdx = getStatusStepIndex(shopOrder.status);
          const etaInfo = getRemainingTimeInfo(
            shopOrder.estimatedDeliveryTime,
            nowMs
          );
          const showEtaBanner =
            !isDelivered &&
            !isCancelled &&
            Boolean(shopOrder.estimatedDeliveryTime);

          const boyLat = shopOrder.assignedDeliveryBoy?.location?.coordinates?.[1];
          const boyLng = shopOrder.assignedDeliveryBoy?.location?.coordinates?.[0];

          return (
            <div
              className="bg-white p-5 rounded-2xl shadow-md border border-gray-200 space-y-5"
              key={shopOrder._id || index}
            >
              {/* Header & Status Badge */}
              <div className="flex flex-wrap justify-between items-start gap-3 border-b pb-3">
                <div>
                  <p className="text-xl font-bold text-blue-950">
                    {shopOrder.shop?.name || "Restaurant"}
                  </p>
                  {shopOrder.shop?.address && (
                    <p className="text-xs text-gray-500">
                      {shopOrder.shop.address}
                      {shopOrder.shop.city ? `, ${shopOrder.shop.city}` : ""}
                    </p>
                  )}
                </div>

                <span
                  className={`text-xs font-bold px-3 py-1 rounded-full border ${
                    STATUS_BADGE_CLASSES[shopOrder.status] ||
                    "bg-gray-100 text-gray-800"
                  }`}
                >
                  {formatOrderStatus(shopOrder.status)}
                </span>
              </div>

              {/* Estimated Delivery Time Banner (20 Minutes) */}
              {showEtaBanner && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <p className="text-sm font-bold text-blue-950">
                      Your order will be delivered in approximately 20 minutes.
                    </p>
                    <p className="text-xs text-blue-800 mt-0.5">
                      Estimated delivery time (not a guaranteed delivery promise).
                    </p>
                  </div>
                  <div className="bg-white border border-blue-200 rounded-xl px-4 py-2 text-center shrink-0">
                    <p className="text-[10px] uppercase font-semibold text-gray-500">
                      Est. Remaining
                    </p>
                    <p className="text-2xl font-extrabold text-blue-950 tabular-nums">
                      {etaInfo.formatted}
                    </p>
                    {etaInfo.isOverdue && (
                      <p className="text-[10px] text-amber-700 font-semibold">
                        Arriving any moment
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Delivery Completion Confirmation */}
              {isDelivered && (
                <div className="bg-green-50 border border-green-300 text-green-900 rounded-xl p-4">
                  <p className="font-bold text-lg">Order Delivered Successfully</p>
                  {shopOrder.deliveredAt && (
                    <p className="text-xs text-green-700 mt-0.5">
                      Delivered on {new Date(shopOrder.deliveredAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}

              {/* Cancelled Banner */}
              {isCancelled && (
                <div className="bg-red-50 border border-red-300 text-red-900 rounded-xl p-4">
                  <p className="font-bold text-base">Order Cancelled</p>
                  {shopOrder.cancellationReason && (
                    <p className="text-xs mt-0.5">{shopOrder.cancellationReason}</p>
                  )}
                </div>
              )}

              {/* Order Progress Timeline */}
              {!isCancelled && (
                <div className="py-2">
                  <p className="text-xs font-bold uppercase text-gray-500 mb-3">
                    Order Progress
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    {ORDER_TIMELINE_STEPS.map((step, stepIdx) => {
                      const reached = stepIdx <= activeStepIdx;
                      return (
                        <div
                          key={step.key}
                          className={`rounded-xl p-2 text-center border text-xs transition ${
                            reached
                              ? "bg-blue-950 text-white border-blue-950 font-semibold"
                              : "bg-gray-50 text-gray-500 border-gray-200"
                          }`}
                        >
                          {step.label}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Delivery Verification OTP for Customer */}
              {!isDelivered && !isCancelled && shopOrder.deliveryOtp && (
                <div className="bg-amber-50 border-2 border-dashed border-amber-400 rounded-xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <p className="text-sm font-bold text-amber-950">
                      Your Delivery Verification OTP
                    </p>
                    <p className="text-xs text-amber-800">
                      Share this code with your delivery partner when receiving the order.
                    </p>
                    {shopOrder.otpExpires && (
                      <p className="text-[11px] text-amber-700 mt-0.5">
                        Valid until{" "}
                        {new Date(shopOrder.otpExpires).toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                  <div className="bg-white border border-amber-300 rounded-xl px-5 py-2 text-2xl font-extrabold tracking-widest text-blue-950">
                    {shopOrder.deliveryOtp}
                  </div>
                </div>
              )}

              {/* Order Items & Address */}
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-gray-800">
                  Items:{" "}
                  <span className="font-normal">
                    {shopOrder.shopOrderItems
                      ?.map((i) => `${i.name} × ${i.quantity}`)
                      .join(", ")}
                  </span>
                </p>
                <p>
                  <span className="font-semibold">Subtotal: </span>₹
                  {shopOrder.subtotal} ({currentOrder.paymentMethod?.toUpperCase()})
                </p>
                <p>
                  <span className="font-semibold">Delivery Address: </span>
                  {currentOrder.deliveryAddress?.text}
                </p>
              </div>

              {/* Delivery Partner Info */}
              {!isDelivered && !isCancelled && (
                <div className="border-t pt-3">
                  {shopOrder.assignedDeliveryBoy ? (
                    <div className="text-sm text-gray-800 bg-gray-50 rounded-xl p-3 border flex flex-wrap justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold uppercase text-gray-500">
                          Assigned Delivery Partner
                        </p>
                        <p className="font-semibold text-blue-950">
                          {shopOrder.assignedDeliveryBoy.fullName}
                        </p>
                      </div>
                      {shopOrder.assignedDeliveryBoy.mobile && (
                        <p className="font-semibold text-gray-700 self-center">
                          Mobile: {shopOrder.assignedDeliveryBoy.mobile}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm font-medium text-gray-600">
                      {shopOrder.status === "pending"
                        ? "Waiting for the restaurant to accept your order."
                        : "Assigning a nearby delivery partner..."}
                    </p>
                  )}
                </div>
              )}

              {/* Live Map */}
              {!isDelivered && !isCancelled && (
                <div>
                  <DeliveryBoyTracking
                    data={{
                      status: shopOrder.status,
                      shop: shopOrder.shop,
                      deliveryBoyName:
                        shopOrder.assignedDeliveryBoy?.fullName ||
                        "Delivery Partner",
                      customerName: currentOrder.user?.fullName || "You",
                      deliveryAddress: currentOrder.deliveryAddress,
                      shopLocation: {
                        lat: shopOrder.shop?.location?.latitude,
                        lng: shopOrder.shop?.location?.longitude,
                      },
                      deliveryBoyLocation: isValidCoordinate(boyLat, boyLng)
                        ? { lat: boyLat, lng: boyLng }
                        : { lat: null, lng: null },
                      customerLocation: {
                        lat: currentOrder.deliveryAddress?.latitude,
                        lng: currentOrder.deliveryAddress?.longitude,
                      },
                    }}
                  />
                </div>
              )}

              {/* Cancel Order Button */}
              {canCancel && (
                <div className="flex justify-end pt-2 border-t">
                  <button
                    type="button"
                    disabled={cancellingShopOrderId === shopOrder._id}
                    onClick={() => handleCancelOrder(shopOrder._id)}
                    className="px-4 py-2 rounded-xl border border-red-300 text-red-700 hover:bg-red-50 text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {cancellingShopOrderId === shopOrder._id
                      ? "Cancelling..."
                      : "Cancel Order"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
    </div>
  );
}

export default TrackOrderPage;
