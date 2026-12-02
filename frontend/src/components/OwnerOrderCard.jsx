import axios from "axios";
import React, { useState } from "react";
import { MdPhone } from "react-icons/md";
import { serverUrl } from "../App";
import { updateOrderStatus, updateRealtimeOrderStatus } from "../redux/userSlice";
import { useDispatch } from "react-redux";
import {
  STATUS_BADGE_CLASSES,
  formatOrderStatus,
} from "../utils/orderHelpers";

function OwnerOrderCard({ data }) {
  const [availableBoys, setAvailableBoys] = useState([]);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const dispatch = useDispatch();

  const shopOrder = data?.shopOrders;
  const shopId = shopOrder?.shop?._id || shopOrder?.shop;
  const status = shopOrder?.status || "pending";
  const isFinalized = ["delivered", "cancelled"].includes(status);
  const isWithDriver = ["picked up", "out of delivery"].includes(status);

  const handleUpdateStatus = async (nextStatus) => {
    if (!nextStatus || !shopId) return;
    setLoading(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const result = await axios.post(
        `${serverUrl}/api/order/update-status/${data._id}/${shopId}`,
        { status: nextStatus },
        { withCredentials: true }
      );
      dispatch(
        updateOrderStatus({
          orderId: data._id,
          shopId,
          shopOrderId: shopOrder?._id,
          status: result.data?.shopOrder?.status || nextStatus,
          assignedDeliveryBoy: result.data?.assignedDeliveryBoy,
          estimatedDeliveryTime: result.data?.estimatedDeliveryTime,
        })
      );
      setAvailableBoys(result.data?.availableBoys || []);
      setStatusMessage(result.data?.message || "");
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message || "Failed to update order status."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRebroadcast = async () => {
    if (!shopOrder?._id) return;
    setLoading(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const result = await axios.post(
        `${serverUrl}/api/order/rebroadcast/${data._id}/${shopOrder._id}`,
        {},
        { withCredentials: true }
      );
      setAvailableBoys(result.data?.availableBoys || []);
      setStatusMessage(result.data?.message || "Broadcasted to delivery partners.");
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message || "Failed to search for delivery partners."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!shopOrder?._id) return;
    setLoading(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      await axios.post(
        `${serverUrl}/api/order/cancel-order/${data._id}/${shopOrder._id}`,
        { reason: "Cancelled by restaurant" },
        { withCredentials: true }
      );
      dispatch(
        updateRealtimeOrderStatus({
          orderId: data._id,
          shopId,
          shopOrderId: shopOrder._id,
          status: "cancelled",
          cancellationReason: "Cancelled by restaurant",
        })
      );
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message || "Failed to cancel order."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow p-4 space-y-4 border border-gray-200">
      <div className="flex flex-wrap justify-between items-start gap-2">
        <div>
          <p className="text-xs text-gray-500 font-semibold">
            Order #{String(data._id).slice(-6)}
          </p>
          <h2 className="text-lg font-semibold text-gray-800">
            {data.user?.fullName || "Customer"}
          </h2>
          {data.user?.email && (
            <p className="text-sm text-gray-500">{data.user.email}</p>
          )}
          {data.user?.mobile && (
            <p className="flex items-center gap-2 text-sm text-gray-600 mt-1">
              <MdPhone />
              <span>{data.user.mobile}</span>
            </p>
          )}
          <p className="text-sm text-gray-600 mt-1">
            Payment:{" "}
            <span className="font-semibold">
              {data.paymentMethod === "cod"
                ? "Cash on Delivery"
                : `${data.paymentMethod?.toUpperCase()} (${data.payment ? "Paid" : "Pending"})`}
            </span>
          </p>
        </div>

        <span
          className={`text-xs font-bold px-3 py-1 rounded-full border ${
            STATUS_BADGE_CLASSES[status] || "bg-gray-100 text-gray-800"
          }`}
        >
          {formatOrderStatus(status)}
        </span>
      </div>

      <div className="flex flex-col items-start gap-1 text-gray-600 text-sm bg-gray-50 p-3 rounded-lg">
        <p className="font-medium text-gray-800">{data?.deliveryAddress?.text}</p>
        <p className="text-xs text-gray-500">
          Lat: {data?.deliveryAddress?.latitude}, Lon: {data?.deliveryAddress?.longitude}
        </p>
      </div>

      <div className="flex space-x-4 overflow-x-auto pb-2">
        {shopOrder?.shopOrderItems?.map((item, index) => (
          <div
            className="flex-shrink-0 w-40 border rounded-lg p-2 bg-white"
            key={index}
          >
            {item.item?.image && (
              <img
                src={item.item.image}
                alt={item.name}
                className="object-cover w-full h-24 rounded"
              />
            )}
            <p className="text-sm font-semibold mt-1">{item.name}</p>
            <p className="text-xs text-gray-500">
              Qty: {item.quantity} × ₹{item.price}
            </p>
          </div>
        ))}
      </div>

      {errorMessage && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
          {errorMessage}
        </div>
      )}
      {statusMessage && (
        <div className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-lg p-2">
          {statusMessage}
        </div>
      )}

      {/* Owner Action Buttons */}
      {!isFinalized && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
          <div className="flex flex-wrap gap-2">
            {status === "pending" && (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleUpdateStatus("preparing")}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 hover:bg-amber-200 cursor-pointer disabled:opacity-50"
              >
                Mark Preparing
              </button>
            )}

            {["pending", "preparing"].includes(status) && (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleUpdateStatus("accepted")}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-950 text-white hover:bg-blue-900 cursor-pointer disabled:opacity-50"
              >
                Accept & Notify Delivery Partner
              </button>
            )}

            {["accepted", "preparing"].includes(status) && (
              <button
                type="button"
                disabled={loading}
                onClick={() => handleUpdateStatus("out of delivery")}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-orange-600 text-white hover:bg-orange-700 cursor-pointer disabled:opacity-50"
              >
                Ready / Out for Delivery
              </button>
            )}

            {["accepted", "out of delivery"].includes(status) &&
              !shopOrder?.assignedDeliveryBoy && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRebroadcast}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-100 text-indigo-900 hover:bg-indigo-200 cursor-pointer disabled:opacity-50"
                >
                  Retry Find Delivery Partner
                </button>
              )}
          </div>

          {!isWithDriver && (
            <button
              type="button"
              disabled={loading}
              onClick={handleCancelOrder}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-red-300 text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
            >
              Cancel Order
            </button>
          )}
        </div>
      )}

      {/* Delivery Partner Info */}
      {["accepted", "assigned", "picked up", "out of delivery"].includes(status) && (
        <div className="mt-2 p-3 border rounded-lg text-sm bg-[#eef0fc]">
          {shopOrder?.assignedDeliveryBoy ? (
            <div>
              <p className="font-semibold text-blue-950">Assigned Delivery Partner:</p>
              <p className="text-gray-800">
                {shopOrder.assignedDeliveryBoy.fullName}
                {shopOrder.assignedDeliveryBoy.mobile
                  ? ` — ${shopOrder.assignedDeliveryBoy.mobile}`
                  : ""}
              </p>
            </div>
          ) : availableBoys.length > 0 ? (
            <div>
              <p className="font-semibold text-blue-950">
                Notified Available Delivery Partners ({availableBoys.length}):
              </p>
              {availableBoys.map((b, index) => (
                <div key={index} className="text-gray-800 text-xs">
                  {b.fullName} {b.mobile ? `- ${b.mobile}` : ""}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-700">
              Waiting for an available delivery partner to accept...
            </p>
          )}
        </div>
      )}

      <div className="text-right font-bold text-gray-800 text-sm">
        Total: ₹{shopOrder?.subtotal}
      </div>
    </div>
  );
}

export default OwnerOrderCard;
