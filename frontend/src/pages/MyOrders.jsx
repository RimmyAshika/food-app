import React, { useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { IoIosArrowRoundBack } from "react-icons/io";
import { useNavigate } from "react-router-dom";
import UserOrderCard from "../components/UserOrderCard";
import OwnerOrderCard from "../components/OwnerOrderCard";
import { addMyOrder, updateRealtimeOrderStatus } from "../redux/userSlice.js";

function MyOrders() {
  const { userData, myOrders, socket, socketConnected } = useSelector(
    (state) => state.user
  );
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [liveAlert, setLiveAlert] = useState("");

  useEffect(() => {
    if (!socket || !userData?._id) return;

    const handleNewOrder = (data) => {
      if (userData.role === "owner") {
        dispatch(addMyOrder(data));
        setLiveAlert(
          `New order #${String(data._id).slice(-6)} received from ${
            data.user?.fullName || "a customer"
          }!`
        );
      }
    };

    const handleStatusUpdated = (payload) => {
      if (!payload?.orderId) return;
      dispatch(updateRealtimeOrderStatus(payload));
    };

    const handleOrderAccepted = (payload) => {
      if (!payload?.orderId) return;
      dispatch(updateRealtimeOrderStatus(payload));
      setLiveAlert(
        `Delivery partner ${
          payload.assignedDeliveryBoy?.fullName || ""
        } accepted order #${String(payload.orderId).slice(-6)}.`
      );
    };

    const handleDeliveryCompleted = (payload) => {
      if (!payload?.orderId) return;
      dispatch(updateRealtimeOrderStatus({ ...payload, status: "delivered" }));
      setLiveAlert(`Order #${String(payload.orderId).slice(-6)} delivered successfully!`);
    };

    const handleOrderCancelled = (payload) => {
      if (!payload?.orderId) return;
      dispatch(updateRealtimeOrderStatus({ ...payload, status: "cancelled" }));
      setLiveAlert(`Order #${String(payload.orderId).slice(-6)} was cancelled.`);
    };

    const handleOrderRejected = (payload) => {
      if (userData.role === "owner" && payload?.allRejected) {
        setLiveAlert(
          payload.message ||
            "All notified delivery partners declined an order. Use Retry to search again."
        );
      }
    };

    socket.on("order:new", handleNewOrder);
    socket.on("order:statusUpdated", handleStatusUpdated);
    socket.on("order:accepted", handleOrderAccepted);
    socket.on("delivery:completed", handleDeliveryCompleted);
    socket.on("delivery:otpVerified", handleDeliveryCompleted);
    socket.on("order:cancelled", handleOrderCancelled);
    socket.on("order:rejected", handleOrderRejected);

    return () => {
      socket.off("order:new", handleNewOrder);
      socket.off("order:statusUpdated", handleStatusUpdated);
      socket.off("order:accepted", handleOrderAccepted);
      socket.off("delivery:completed", handleDeliveryCompleted);
      socket.off("delivery:otpVerified", handleDeliveryCompleted);
      socket.off("order:cancelled", handleOrderCancelled);
      socket.off("order:rejected", handleOrderRejected);
    };
  }, [socket, userData?._id, userData?.role, dispatch]);

  return (
    <div className="w-full min-h-screen bg-white flex justify-center px-4 pb-10">
      <div className="w-full max-w-[800px] p-4">
        <div className="flex items-center justify-between gap-[20px] mb-6">
          <div className="flex items-center gap-[16px]">
            <div className="z-[10]" onClick={() => navigate("/")}>
              <IoIosArrowRoundBack
                size={45}
                className="text-red-950 cursor-pointer"
              />
            </div>
            <h1 className="text-2xl font-bold text-start">
              {userData?.role === "owner" ? "Restaurant Orders" : "My Orders"}
            </h1>
          </div>

          <span
            className={`text-xs px-3 py-1 rounded-full font-semibold border ${
              socketConnected
                ? "bg-green-50 text-green-700 border-green-300"
                : "bg-amber-50 text-amber-700 border-amber-300"
            }`}
          >
            {socketConnected ? "● Live" : "○ Reconnecting"}
          </span>
        </div>

        {liveAlert && (
          <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-sm flex justify-between items-center">
            <span>{liveAlert}</span>
            <button
              type="button"
              onClick={() => setLiveAlert("")}
              className="font-bold px-2 cursor-pointer"
            >
              ×
            </button>
          </div>
        )}

        {(!myOrders || myOrders.length === 0) ? (
          <div className="bg-gray-50 border rounded-2xl p-8 text-center text-gray-500">
            <p className="font-semibold text-gray-700">No orders yet</p>
            <p className="text-xs mt-1">
              {userData?.role === "owner"
                ? "Incoming customer orders will appear here instantly."
                : "Your placed orders will appear here."}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {myOrders.map((order, index) =>
              userData?.role === "user" ? (
                <UserOrderCard data={order} key={order._id || index} />
              ) : userData?.role === "owner" ? (
                <OwnerOrderCard data={order} key={order._id || index} />
              ) : null
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default MyOrders;
