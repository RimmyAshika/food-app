import React, { useEffect, useState } from "react";
import { FaClock, FaCheckCircle } from "react-icons/fa";

function CountdownTimer({ estimatedDeliveryTime, status, routeDurationMinutes }) {
  const [remainingMs, setRemainingMs] = useState(() => {
    if (!estimatedDeliveryTime) return null;
    return Math.max(0, new Date(estimatedDeliveryTime).getTime() - Date.now());
  });

  useEffect(() => {
    if (status === "delivered" || !estimatedDeliveryTime) {
      setRemainingMs(status === "delivered" ? 0 : null);
      return;
    }

    const updateRemaining = () => {
      const target = new Date(estimatedDeliveryTime).getTime();
      if (Number.isNaN(target)) {
        setRemainingMs(null);
        return;
      }
      setRemainingMs(Math.max(0, target - Date.now()));
    };

    updateRemaining();
    const interval = setInterval(updateRemaining, 1000);
    return () => clearInterval(interval);
  }, [estimatedDeliveryTime, status]);

  if (status === "delivered") {
    return (
      <div className="bg-green-50 border border-green-300 rounded-xl p-4 flex items-center gap-3 text-green-800">
        <FaCheckCircle className="text-green-600 text-2xl shrink-0" />
        <div>
          <p className="font-bold text-base">Order Delivered Successfully</p>
          <p className="text-xs text-green-700">Thank you for ordering with QuickBite!</p>
        </div>
      </div>
    );
  }

  if (!estimatedDeliveryTime || remainingMs === null) {
    return (
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center gap-3 text-blue-950">
        <FaClock className="text-blue-700 text-xl shrink-0" />
        <div>
          <p className="font-semibold text-sm">Estimated Delivery Time: 20 Minutes</p>
          <p className="text-xs text-blue-800">
            Countdown timer will start as soon as the restaurant accepts your order. (Initial estimate, not a guaranteed delivery promise)
          </p>
        </div>
      </div>
    );
  }

  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  const isDelayed = remainingMs === 0;

  return (
    <div className={`rounded-xl p-4 border ${isDelayed ? "bg-amber-50 border-amber-300 text-amber-950" : "bg-blue-50 border-blue-200 text-blue-950"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <FaClock className={`text-2xl mt-0.5 shrink-0 ${isDelayed ? "text-amber-600" : "text-blue-700"}`} />
          <div>
            <p className="font-bold text-sm sm:text-base">
              {isDelayed
                ? "Your order is taking a little longer than expected and will arrive shortly."
                : `Your order will be delivered in approximately ${Math.max(1, Math.ceil(totalSeconds / 60))} minute${Math.ceil(totalSeconds / 60) === 1 ? "" : "s"}.`}
            </p>
            <p className="text-xs opacity-85 mt-0.5">
              Estimated Delivery Time: 20 Minutes
              {routeDurationMinutes ? ` (Live route est: ~${routeDurationMinutes} min)` : ""}
              {" • "}Initial estimate, not guaranteed
            </p>
          </div>
        </div>
        <div className="bg-white px-4 py-2 rounded-xl border shadow-sm text-center min-w-[96px]">
          <p className="text-[10px] uppercase tracking-wider font-semibold text-gray-500">
            {isDelayed ? "Delayed" : "ETA Timer"}
          </p>
          <p className={`text-xl font-mono font-bold ${isDelayed ? "text-amber-600" : "text-blue-950"}`}>
            {formattedTime}
          </p>
        </div>
      </div>
    </div>
  );
}

export default CountdownTimer;
