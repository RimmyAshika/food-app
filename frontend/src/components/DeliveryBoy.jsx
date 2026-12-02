import React, { useCallback, useEffect, useMemo, useState } from "react";
import Nav from "./Nav";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { serverUrl } from "../App";
import DeliveryBoyTracking from "./DeliveryBoyTracking";
import { setLocationStatus, setUserCoordinates, setUserData } from "../redux/userSlice";
import {
  STATUS_BADGE_CLASSES,
  formatOrderStatus,
  getRemainingTimeInfo,
  isValidCoordinate,
} from "../utils/orderHelpers";

const DeliveryBoy = () => {
  const dispatch = useDispatch();
  const { userData, socket, socketConnected, locationError } = useSelector(
    (state) => state.user
  );

  const [activeTab, setActiveTab] = useState("active");
  const [availableAssignments, setAvailableAssignments] = useState([]);
  const [currentOrder, setCurrentOrder] = useState(null);
  const [deliveryHistory, setDeliveryHistory] = useState([]);

  const [loadingInitial, setLoadingInitial] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);

  const [otp, setOtp] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpError, setOtpError] = useState("");
  const [otpSuccess, setOtpSuccess] = useState("");

  const [errorBanner, setErrorBanner] = useState("");
  const [noticeBanner, setNoticeBanner] = useState("");
  const [nowMs, setNowMs] = useState(Date.now());

  const getAssignments = useCallback(async () => {
    try {
      const result = await axios.get(`${serverUrl}/api/order/get-assignments`, {
        withCredentials: true,
      });
      setAvailableAssignments(Array.isArray(result.data) ? result.data : []);
    } catch (error) {
      setErrorBanner(
        error?.response?.data?.message || "Failed to load available delivery assignments."
      );
    }
  }, []);

  const getCurrentOrder = useCallback(async () => {
    try {
      const result = await axios.get(`${serverUrl}/api/order/get-current-order`, {
        withCredentials: true,
      });
      setCurrentOrder(result.data || null);
    } catch (error) {
      setErrorBanner(
        error?.response?.data?.message || "Failed to load current active order."
      );
    }
  }, []);

  const getDeliveryHistory = useCallback(async () => {
    try {
      const result = await axios.get(`${serverUrl}/api/order/delivery-orders`, {
        withCredentials: true,
      });
      setDeliveryHistory(Array.isArray(result.data) ? result.data : []);
    } catch (error) {
      console.log("Failed to load delivery history:", error?.response?.data?.message || error.message);
    }
  }, []);

  const loadDashboardData = useCallback(async () => {
    setLoadingInitial(true);
    setErrorBanner("");
    await Promise.all([getAssignments(), getCurrentOrder(), getDeliveryHistory()]);
    setLoadingInitial(false);
  }, [getAssignments, getCurrentOrder, getDeliveryHistory]);

  useEffect(() => {
    if (userData?._id) {
      loadDashboardData();
    }
  }, [userData?._id, loadDashboardData]);

  // Countdown tick for ETA & OTP resend cooldown
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
      setOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Join active order room for real-time updates
  useEffect(() => {
    if (!socket || !socketConnected || !currentOrder?._id) return;
    socket.emit("order:join", { orderId: currentOrder._id });
    return () => {
      socket.emit("order:leave", { orderId: currentOrder._id });
    };
  }, [socket, socketConnected, currentOrder?._id]);

  // Socket.IO listeners for delivery boy real-time events
  useEffect(() => {
    if (!socket || !userData?._id) return;

    const handleOrderAssigned = (data) => {
      if (!data?.assignmentId) return;
      if (data.sentTo && String(data.sentTo) !== String(userData._id)) return;
      setAvailableAssignments((prev) => {
        if (prev.some((item) => String(item.assignmentId) === String(data.assignmentId))) {
          return prev;
        }
        return [data, ...prev];
      });
      setNoticeBanner(`New delivery request from ${data.shopName || "a restaurant"}!`);
    };

    const handleAssignmentTaken = ({ assignmentId }) => {
      if (!assignmentId) return;
      setAvailableAssignments((prev) =>
        prev.filter((item) => String(item.assignmentId) !== String(assignmentId))
      );
    };

    const handleOrderRejected = ({ assignmentId }) => {
      if (!assignmentId) return;
      setAvailableAssignments((prev) =>
        prev.filter((item) => String(item.assignmentId) !== String(assignmentId))
      );
    };

    const handleStatusUpdated = (payload) => {
      if (!payload?.orderId) return;
      setCurrentOrder((prev) => {
        if (!prev || String(prev._id) !== String(payload.orderId)) return prev;
        if (["delivered", "cancelled"].includes(payload.status)) {
          return null;
        }
        return {
          ...prev,
          estimatedDeliveryTime:
            payload.estimatedDeliveryTime !== undefined
              ? payload.estimatedDeliveryTime
              : prev.estimatedDeliveryTime,
          shopOrder: {
            ...prev.shopOrder,
            status: payload.status || prev.shopOrder?.status,
            estimatedDeliveryTime:
              payload.estimatedDeliveryTime !== undefined
                ? payload.estimatedDeliveryTime
                : prev.shopOrder?.estimatedDeliveryTime,
            otpSent: payload.otpSent !== undefined ? payload.otpSent : prev.shopOrder?.otpSent,
            otpExpires:
              payload.otpExpires !== undefined
                ? payload.otpExpires
                : prev.shopOrder?.otpExpires,
          },
        };
      });
      if (["delivered", "cancelled"].includes(payload.status)) {
        getDeliveryHistory();
        getAssignments();
      }
    };

    const handleDeliveryCompleted = (payload) => {
      if (!payload?.orderId) return;
      setCurrentOrder((prev) =>
        prev && String(prev._id) === String(payload.orderId) ? null : prev
      );
      setOtp("");
      setOtpError("");
      setOtpSuccess("Order Delivered Successfully!");
      getDeliveryHistory();
      getAssignments();
    };

    const handleOrderCancelled = (payload) => {
      if (!payload?.orderId) return;
      setAvailableAssignments((prev) =>
        prev.filter((item) => String(item.orderId) !== String(payload.orderId))
      );
      setCurrentOrder((prev) => {
        if (prev && String(prev._id) === String(payload.orderId)) {
          setNoticeBanner(
            `Order #${String(payload.orderId).slice(-6)} was cancelled${
              payload.cancellationReason ? `: ${payload.cancellationReason}` : "."
            }`
          );
          return null;
        }
        return prev;
      });
      getDeliveryHistory();
    };

    socket.on("order:assigned", handleOrderAssigned);
    socket.on("assignment:taken", handleAssignmentTaken);
    socket.on("order:rejected", handleOrderRejected);
    socket.on("order:statusUpdated", handleStatusUpdated);
    socket.on("delivery:completed", handleDeliveryCompleted);
    socket.on("order:cancelled", handleOrderCancelled);

    return () => {
      socket.off("order:assigned", handleOrderAssigned);
      socket.off("assignment:taken", handleAssignmentTaken);
      socket.off("order:rejected", handleOrderRejected);
      socket.off("order:statusUpdated", handleStatusUpdated);
      socket.off("delivery:completed", handleDeliveryCompleted);
      socket.off("order:cancelled", handleOrderCancelled);
    };
  }, [socket, userData?._id, getDeliveryHistory, getAssignments]);

  const handleToggleAvailability = async () => {
    setAvailabilityLoading(true);
    setErrorBanner("");
    try {
      const nextState = !(userData?.isAvailable !== false);
      const res = await axios.post(
        `${serverUrl}/api/user/availability`,
        { isAvailable: nextState },
        { withCredentials: true }
      );
      if (res.data?.user) {
        dispatch(setUserData(res.data.user));
      } else {
        dispatch(setUserData({ ...userData, isAvailable: nextState }));
      }
      setNoticeBanner(res.data?.message || "Availability updated");
    } catch (error) {
      setErrorBanner(
        error?.response?.data?.message || "Failed to update availability status."
      );
    } finally {
      setAvailabilityLoading(false);
    }
  };

  const handleRetryGps = () => {
    if (!navigator?.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        dispatch(setUserCoordinates({ lat, lng }));
        dispatch(setLocationStatus({ error: null, permission: "granted" }));
        try {
          await axios.post(
            `${serverUrl}/api/user/update-location`,
            { lat, lng },
            { withCredentials: true }
          );
          setNoticeBanner("GPS location updated.");
        } catch {
          // ignore
        }
      },
      (err) => {
        dispatch(
          setLocationStatus({
            error: err.message || "Unable to get GPS location.",
            permission: err.code === 1 ? "denied" : "error",
          })
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const acceptOrder = async (assignmentId) => {
    setActionLoadingId(assignmentId);
    setErrorBanner("");
    setNoticeBanner("");
    setOtpSuccess("");
    setOtpError("");
    try {
      const result = await axios.post(
        `${serverUrl}/api/order/accept-order/${assignmentId}`,
        {},
        { withCredentials: true }
      );
      setAvailableAssignments((prev) =>
        prev.filter((item) => String(item.assignmentId) !== String(assignmentId))
      );
      setNoticeBanner(result.data?.message || "Order accepted!");
      await Promise.all([getCurrentOrder(), getAssignments(), getDeliveryHistory()]);
    } catch (error) {
      setErrorBanner(error?.response?.data?.message || "Unable to accept order.");
      await getAssignments();
    } finally {
      setActionLoadingId(null);
    }
  };

  const rejectOrder = async (assignmentId) => {
    setActionLoadingId(assignmentId);
    setErrorBanner("");
    try {
      await axios.post(
        `${serverUrl}/api/order/reject-order/${assignmentId}`,
        {},
        { withCredentials: true }
      );
      setAvailableAssignments((prev) =>
        prev.filter((item) => String(item.assignmentId) !== String(assignmentId))
      );
      setNoticeBanner("Order declined.");
    } catch (error) {
      setErrorBanner(error?.response?.data?.message || "Unable to reject order.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleUpdateDeliveryStatus = async (status, delayMinutes) => {
    if (!currentOrder?._id || !currentOrder?.shopOrder?._id) return;
    setStatusUpdating(true);
    setErrorBanner("");
    setNoticeBanner("");
    try {
      const result = await axios.post(
        `${serverUrl}/api/order/delivery-status/${currentOrder._id}/${currentOrder.shopOrder._id}`,
        {
          ...(status ? { status } : {}),
          ...(delayMinutes ? { delayMinutes } : {}),
        },
        { withCredentials: true }
      );
      const updatedShopOrder = result.data?.shopOrder;
      if (updatedShopOrder) {
        setCurrentOrder((prev) =>
          prev
            ? {
                ...prev,
                estimatedDeliveryTime: updatedShopOrder.estimatedDeliveryTime,
                shopOrder: updatedShopOrder,
              }
            : null
        );
      }
      setNoticeBanner(result.data?.message || "Status updated.");
    } catch (error) {
      setErrorBanner(
        error?.response?.data?.message || "Failed to update delivery status."
      );
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleSendOtp = async () => {
    if (!currentOrder?._id || !currentOrder?.shopOrder?._id) return;
    setOtpSending(true);
    setOtpError("");
    setOtpSuccess("");
    try {
      const result = await axios.post(
        `${serverUrl}/api/order/send-delivery-otp`,
        {
          orderId: currentOrder._id,
          shopOrderId: currentOrder.shopOrder._id,
        },
        { withCredentials: true }
      );
      setOtpCooldown(result.data?.cooldownSeconds || 30);
      setOtpSuccess(result.data?.message || "Delivery OTP sent to customer.");
      setCurrentOrder((prev) =>
        prev
          ? {
              ...prev,
              shopOrder: {
                ...prev.shopOrder,
                otpSent: true,
                otpExpires: result.data?.otpExpires || prev.shopOrder?.otpExpires,
              },
            }
          : null
      );
    } catch (error) {
      const retryAfter = error?.response?.data?.retryAfter;
      if (retryAfter) {
        setOtpCooldown(Number(retryAfter));
      }
      setOtpError(error?.response?.data?.message || "Failed to send OTP.");
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!currentOrder?._id || !currentOrder?.shopOrder?._id) return;
    if (!otp.trim()) {
      setOtpError("Please enter the customer's delivery OTP.");
      return;
    }

    setOtpVerifying(true);
    setOtpError("");
    setOtpSuccess("");
    try {
      const result = await axios.post(
        `${serverUrl}/api/order/verify-delivery-otp`,
        {
          orderId: currentOrder._id,
          shopOrderId: currentOrder.shopOrder._id,
          otp: otp.trim(),
        },
        { withCredentials: true }
      );
      setOtp("");
      setCurrentOrder(null);
      setNoticeBanner(result.data?.message || "Order Delivered Successfully!");
      await Promise.all([getAssignments(), getDeliveryHistory()]);
    } catch (error) {
      setOtpError(error?.response?.data?.message || "OTP verification failed.");
    } finally {
      setOtpVerifying(false);
    }
  };

  const liveLat = userData?.location?.coordinates?.[1];
  const liveLng = userData?.location?.coordinates?.[0];
  const hasValidLiveGps = isValidCoordinate(liveLat, liveLng);
  const isAvailable = userData?.isAvailable !== false;

  const liveTrackingData = useMemo(() => {
    if (!currentOrder) return null;
    const boyLoc = hasValidLiveGps
      ? { lat: Number(liveLat), lng: Number(liveLng) }
      : currentOrder.deliveryBoyLocation;

    return {
      ...currentOrder,
      deliveryBoyLocation: boyLoc,
      deliveryBoyName: userData?.fullName || "You",
      customerName: currentOrder.user?.fullName || "Customer",
    };
  }, [currentOrder, hasValidLiveGps, liveLat, liveLng, userData?.fullName]);

  const currentEtaInfo = getRemainingTimeInfo(
    currentOrder?.shopOrder?.estimatedDeliveryTime || currentOrder?.estimatedDeliveryTime,
    nowMs
  );

  const completedHistory = deliveryHistory.filter(
    (d) => d.status === "delivered" || d.assignmentStatus === "completed"
  );
  const otherHistory = deliveryHistory.filter(
    (d) => d.status !== "delivered" && d.assignmentStatus !== "completed" && d.assignmentStatus !== "assigned"
  );
  const historyToShow = [...completedHistory, ...otherHistory];

  return (
    <div className="w-screen min-h-screen flex flex-col gap-5 items-center bg-gradient-to-b from-[#FFF2F2] to-[#f4f6fc] pb-12 overflow-y-auto">
      <Nav />

      <div className="w-full max-w-[820px] flex flex-col gap-5 items-center px-3">
        {/* Profile & Availability Card */}
        <div className="bg-white rounded-2xl shadow-md p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center w-full border border-orange-100 gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-[#0c267b]">
                Welcome, {userData?.fullName}
              </h1>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${
                  socketConnected
                    ? "bg-green-50 text-green-700 border-green-300"
                    : "bg-amber-50 text-amber-700 border-amber-300"
                }`}
              >
                {socketConnected ? "● Live Connected" : "○ Connecting..."}
              </span>
            </div>
            <p className="text-xs text-gray-600 mt-1">
              {userData?.email} {userData?.mobile ? `• ${userData.mobile}` : ""}
            </p>
            <p className="text-xs text-[#0c267b] mt-1">
              <span className="font-semibold">GPS Location: </span>
              {hasValidLiveGps
                ? `${Number(liveLat).toFixed(5)}, ${Number(liveLng).toFixed(5)}`
                : "Not available yet"}
            </p>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              type="button"
              disabled={availabilityLoading}
              onClick={handleToggleAvailability}
              className={`px-4 py-2 rounded-full text-sm font-semibold transition cursor-pointer shadow-sm ${
                isAvailable
                  ? "bg-green-600 hover:bg-green-700 text-white"
                  : "bg-gray-200 hover:bg-gray-300 text-gray-800"
              } disabled:opacity-60`}
            >
              {availabilityLoading
                ? "Updating..."
                : isAvailable
                ? "Status: Available"
                : "Status: Unavailable"}
            </button>
          </div>
        </div>

        {/* Location Permission Fallback Warning */}
        {locationError && (
          <div className="w-full bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-3 text-sm flex items-center justify-between gap-3">
            <span>{locationError}</span>
            <button
              type="button"
              onClick={handleRetryGps}
              className="shrink-0 bg-amber-700 text-white px-3 py-1 rounded-lg text-xs font-semibold hover:bg-amber-800 cursor-pointer"
            >
              Retry GPS
            </button>
          </div>
        )}

        {/* Error & Notice Banners */}
        {errorBanner && (
          <div className="w-full bg-red-50 border border-red-300 text-red-800 rounded-xl p-3 text-sm flex justify-between items-center">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner("")}
              className="font-bold text-red-900 px-2 cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {noticeBanner && (
          <div className="w-full bg-blue-50 border border-blue-200 text-blue-900 rounded-xl p-3 text-sm flex justify-between items-center">
            <span>{noticeBanner}</span>
            <button
              type="button"
              onClick={() => setNoticeBanner("")}
              className="font-bold text-blue-900 px-2 cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="w-full flex gap-2 bg-white p-1.5 rounded-xl shadow-sm border border-orange-100">
          <button
            type="button"
            onClick={() => setActiveTab("active")}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
              activeTab === "active"
                ? "bg-blue-950 text-white"
                : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            {currentOrder
              ? "Active Delivery (1)"
              : `Available Orders (${availableAssignments.length})`}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("history");
              getDeliveryHistory();
            }}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
              activeTab === "history"
                ? "bg-blue-950 text-white"
                : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            Delivery History ({historyToShow.length})
          </button>
        </div>

        {/* Loading State */}
        {loadingInitial && (
          <div className="bg-white rounded-2xl p-8 shadow-md w-full border border-orange-100 text-center text-gray-600">
            Loading your delivery dashboard...
          </div>
        )}

        {/* TAB 1: ACTIVE / AVAILABLE */}
        {!loadingInitial && activeTab === "active" && (
          <>
            {/* Available Orders when no active order */}
            {!currentOrder && (
              <div className="bg-white rounded-2xl p-5 shadow-md w-full border border-orange-100">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-lg font-bold text-[#0c267b]">
                    Available Delivery Orders
                  </h2>
                  <button
                    type="button"
                    onClick={getAssignments}
                    className="text-xs font-semibold text-blue-900 border border-blue-200 px-3 py-1 rounded-lg hover:bg-blue-50 cursor-pointer"
                  >
                    Refresh
                  </button>
                </div>

                {!isAvailable && (
                  <div className="mb-4 p-3 rounded-xl bg-gray-100 text-gray-700 text-xs">
                    You are currently marked <strong>Unavailable</strong>. Switch to Available to receive instant new order alerts.
                  </div>
                )}

                <div className="space-y-4">
                  {availableAssignments.length > 0 ? (
                    availableAssignments.map((a) => (
                      <div
                        className="border border-gray-200 rounded-xl p-4 flex flex-col sm:flex-row justify-between gap-4 hover:shadow-sm transition"
                        key={a.assignmentId}
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-md text-[#0c267b] font-bold">
                              {a.shopName}
                            </p>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-900 font-semibold border border-blue-200">
                              {a.paymentMethod === "cod"
                                ? `COD: Collect ₹${a.subtotal}`
                                : "Paid Online"}
                            </span>
                          </div>
                          {a.shopAddress && (
                            <p className="text-xs text-gray-600">
                              <span className="font-semibold">Pickup: </span>
                              {a.shopAddress}
                            </p>
                          )}
                          <p className="text-sm text-gray-900">
                            <span className="font-semibold">Deliver To: </span>
                            {a.customerName}
                            {a.customerMobile ? ` (${a.customerMobile})` : ""}
                          </p>
                          <p className="text-xs text-gray-700">
                            <span className="font-semibold">Address: </span>
                            {a.deliveryAddress?.text}
                          </p>
                          <div className="text-xs text-gray-600 pt-1">
                            {a.items?.map((item, idx) => (
                              <span key={idx} className="inline-block mr-2 bg-gray-100 px-2 py-0.5 rounded">
                                {item.name} × {item.quantity}
                              </span>
                            ))}
                          </div>
                          <p className="text-base font-bold text-blue-950 pt-1">
                            {a.items?.length || 0} item(s) | ₹{a.subtotal}
                          </p>
                        </div>

                        <div className="flex sm:flex-col justify-end gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={actionLoadingId === a.assignmentId}
                            className="bg-blue-950 hover:bg-blue-900 cursor-pointer text-white px-5 py-2 rounded-lg text-sm font-semibold disabled:opacity-50"
                            onClick={() => acceptOrder(a.assignmentId)}
                          >
                            {actionLoadingId === a.assignmentId ? "Accepting..." : "Accept"}
                          </button>
                          <button
                            type="button"
                            disabled={actionLoadingId === a.assignmentId}
                            className="bg-white hover:bg-red-50 border border-red-300 text-red-700 cursor-pointer px-5 py-2 rounded-lg text-sm font-semibold disabled:opacity-50"
                            onClick={() => rejectOrder(a.assignmentId)}
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-center py-8 text-gray-500">
                      <p className="font-medium">No Available Orders Right Now</p>
                      <p className="text-xs mt-1">
                        New orders accepted by restaurants will appear here automatically.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Current Active Order */}
            {currentOrder && (
              <div className="bg-white rounded-2xl p-5 shadow-md w-full border border-orange-100 space-y-4">
                <div className="flex flex-wrap justify-between items-center gap-2 border-b pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#0c267b]">
                      Active Order #{String(currentOrder._id).slice(-6)}
                    </h2>
                    <p className="text-xs text-gray-500">
                      {currentOrder.paymentMethod === "cod"
                        ? `Cash on Delivery — Collect ₹${currentOrder.shopOrder?.subtotal ?? currentOrder.totalAmount}`
                        : `Paid (${currentOrder.paymentMethod?.toUpperCase()})`}
                    </p>
                  </div>

                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full border ${
                      STATUS_BADGE_CLASSES[currentOrder.shopOrder?.status] ||
                      "bg-blue-100 text-blue-900"
                    }`}
                  >
                    {formatOrderStatus(currentOrder.shopOrder?.status)}
                  </span>
                </div>

                {/* Synchronized Estimated Delivery Countdown */}
                {(currentOrder.shopOrder?.estimatedDeliveryTime ||
                  currentOrder.estimatedDeliveryTime) && (
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div>
                      <p className="text-xs font-semibold text-blue-900">
                        Estimated Delivery Countdown
                      </p>
                      <p className="text-lg font-bold text-blue-950">
                        {currentEtaInfo.isOverdue
                          ? "00:00 (Arriving / Delayed)"
                          : `${currentEtaInfo.formatted} remaining`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs text-gray-600 mr-1">Add Delay:</span>
                      {[5, 10, 15].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          disabled={statusUpdating}
                          onClick={() => handleUpdateDeliveryStatus(null, mins)}
                          className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white border border-blue-300 text-blue-900 hover:bg-blue-100 cursor-pointer disabled:opacity-50"
                        >
                          +{mins}m
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Restaurant & Customer Details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="border rounded-xl p-3 bg-gray-50/70">
                    <p className="text-xs font-bold uppercase text-gray-500 mb-1">
                      Pickup Restaurant
                    </p>
                    <p className="text-sm font-bold text-[#0c267b]">
                      {currentOrder.shop?.name || currentOrder.shopOrder?.shop?.name}
                    </p>
                    <p className="text-xs text-gray-600 mt-0.5">
                      {currentOrder.shop?.address}
                      {currentOrder.shop?.city ? `, ${currentOrder.shop.city}` : ""}
                    </p>
                  </div>

                  <div className="border rounded-xl p-3 bg-gray-50/70">
                    <p className="text-xs font-bold uppercase text-gray-500 mb-1">
                      Customer Details
                    </p>
                    <p className="text-sm font-bold text-gray-900">
                      {currentOrder.user?.fullName || "Customer"}
                    </p>
                    {currentOrder.user?.mobile && (
                      <p className="text-xs text-blue-900 font-medium">
                        Phone: {currentOrder.user.mobile}
                      </p>
                    )}
                    <p className="text-xs text-gray-600 mt-0.5">
                      {currentOrder.deliveryAddress?.text}
                    </p>
                  </div>
                </div>

                {/* Order Items */}
                <div className="border rounded-xl p-3">
                  <p className="text-xs font-bold uppercase text-gray-500 mb-2">
                    Order Items ({currentOrder.shopOrder?.shopOrderItems?.length || 0})
                  </p>
                  <div className="divide-y text-sm">
                    {currentOrder.shopOrder?.shopOrderItems?.map((item, idx) => (
                      <div key={idx} className="py-1.5 flex justify-between">
                        <span>
                          {item.name} × {item.quantity}
                        </span>
                        <span className="font-semibold">
                          ₹{Number(item.price) * Number(item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t mt-2 pt-2 flex justify-between font-bold text-blue-950">
                    <span>Order Subtotal</span>
                    <span>₹{currentOrder.shopOrder?.subtotal}</span>
                  </div>
                </div>

                {/* Delivery Status Progression Actions */}
                <div className="flex flex-wrap gap-2">
                  {["accepted", "assigned"].includes(currentOrder.shopOrder?.status) && (
                    <button
                      type="button"
                      disabled={statusUpdating}
                      onClick={() => handleUpdateDeliveryStatus("picked up")}
                      className="flex-1 bg-purple-700 hover:bg-purple-800 text-white font-semibold py-2.5 px-4 rounded-xl shadow-sm transition cursor-pointer disabled:opacity-50"
                    >
                      {statusUpdating ? "Updating..." : "Mark as Picked Up"}
                    </button>
                  )}

                  {["accepted", "assigned", "picked up"].includes(
                    currentOrder.shopOrder?.status
                  ) && (
                    <button
                      type="button"
                      disabled={statusUpdating}
                      onClick={() => handleUpdateDeliveryStatus("out of delivery")}
                      className="flex-1 bg-orange-600 hover:bg-orange-700 text-white font-semibold py-2.5 px-4 rounded-xl shadow-sm transition cursor-pointer disabled:opacity-50"
                    >
                      {statusUpdating ? "Updating..." : "Mark Out for Delivery"}
                    </button>
                  )}
                </div>

                {/* Live Map */}
                <DeliveryBoyTracking data={liveTrackingData} />

                {/* OTP Verification Section */}
                <div className="mt-2 p-4 border rounded-xl bg-gray-50 space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <p className="text-sm font-bold text-gray-900">
                        Delivery OTP Verification
                      </p>
                      <p className="text-xs text-gray-600">
                        Ask {currentOrder.user?.fullName || "the customer"} for the OTP shown on their tracking page.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={otpSending || otpCooldown > 0}
                      onClick={handleSendOtp}
                      className="bg-green-600 hover:bg-green-700 text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {otpSending
                        ? "Sending..."
                        : otpCooldown > 0
                        ? `Resend in ${otpCooldown}s`
                        : currentOrder.shopOrder?.otpSent
                        ? "Resend OTP"
                        : "Send OTP to Customer"}
                    </button>
                  </div>

                  {otpError && (
                    <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
                      {otpError}
                    </p>
                  )}
                  {otpSuccess && (
                    <p className="text-xs font-semibold text-green-700 bg-green-50 border border-green-200 rounded-lg p-2">
                      {otpSuccess}
                    </p>
                  )}

                  <form onSubmit={handleVerifyOtp} className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      className="flex-1 border border-gray-300 bg-white px-3 py-2 rounded-lg text-sm tracking-widest font-semibold focus:outline-none focus:ring-2 focus:ring-blue-900"
                      placeholder="Enter 6-digit Customer OTP"
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                      value={otp}
                    />
                    <button
                      type="submit"
                      disabled={otpVerifying}
                      className="bg-blue-950 hover:bg-blue-900 text-white px-6 py-2 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {otpVerifying ? "Verifying..." : "Verify & Complete Delivery"}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: DELIVERY HISTORY */}
        {!loadingInitial && activeTab === "history" && (
          <div className="bg-white rounded-2xl p-5 shadow-md w-full border border-orange-100 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold text-[#0c267b]">Delivery History</h2>
              <button
                type="button"
                onClick={getDeliveryHistory}
                className="text-xs font-semibold text-blue-900 border border-blue-200 px-3 py-1 rounded-lg hover:bg-blue-50 cursor-pointer"
              >
                Refresh
              </button>
            </div>

            {historyToShow.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p className="font-medium">No completed deliveries yet.</p>
                <p className="text-xs mt-1">
                  Completed and cancelled orders assigned to you will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {historyToShow.map((order) => (
                  <div
                    key={order.assignmentId}
                    className="border border-gray-200 rounded-xl p-4 space-y-2"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="font-bold text-[#0c267b]">
                          {order.shop?.name || "Restaurant"} • #
                          {String(order.orderId).slice(-6)}
                        </p>
                        <p className="text-xs text-gray-600">
                          Customer: {order.user?.fullName || "Customer"} •{" "}
                          {order.deliveryAddress?.text}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                          STATUS_BADGE_CLASSES[order.status] ||
                          "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {formatOrderStatus(order.status)}
                      </span>
                    </div>

                    <div className="flex flex-wrap justify-between items-center text-xs text-gray-600 pt-1 border-t">
                      <span>
                        {order.items?.map((i) => `${i.name} × ${i.quantity}`).join(", ")}
                      </span>
                      <span className="font-bold text-blue-950 text-sm">
                        ₹{order.subtotal} ({order.paymentMethod?.toUpperCase()})
                      </span>
                    </div>

                    {order.deliveredAt && (
                      <p className="text-[11px] text-green-700">
                        Delivered at: {new Date(order.deliveredAt).toLocaleString()}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default DeliveryBoy;
