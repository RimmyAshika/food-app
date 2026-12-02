import React, { useEffect, useState } from "react";
import Nav from "./Nav";
import { useDispatch, useSelector } from "react-redux";
import { FaUtensils } from "react-icons/fa6";
import { useNavigate } from "react-router-dom";
import { FaPen } from "react-icons/fa6";
import OwnerItemCard from "./OwnerItemCard";
import { addMyOrder, updateRealtimeOrderStatus } from "../redux/userSlice";

function OwnerDashboard() {
  const { myShopData } = useSelector((state) => state.owner);
  const { socket, userData } = useSelector((state) => state.user);
  const [newOrderAlert, setNewOrderAlert] = useState(null);
  const dispatch = useDispatch();
  const naviagte = useNavigate();

  useEffect(() => {
    if (!socket || userData?.role !== "owner") return;

    const handleNewOrder = (data) => {
      dispatch(addMyOrder(data));
      setNewOrderAlert(data);
    };

    const handleStatusUpdated = (payload) => {
      if (payload?.orderId) {
        dispatch(updateRealtimeOrderStatus(payload));
      }
    };

    const handleDeliveryCompleted = (payload) => {
      handleStatusUpdated({ ...payload, status: "delivered" });
    };

    socket.on("order:new", handleNewOrder);
    socket.on("order:statusUpdated", handleStatusUpdated);
    socket.on("order:accepted", handleStatusUpdated);
    socket.on("delivery:completed", handleDeliveryCompleted);

    return () => {
      socket.off("order:new", handleNewOrder);
      socket.off("order:statusUpdated", handleStatusUpdated);
      socket.off("order:accepted", handleStatusUpdated);
      socket.off("delivery:completed", handleDeliveryCompleted);
    };
  }, [socket, userData?.role, dispatch]);

  return (
    <div className=" w-full min-h-screen  bg-white flex flex-col items-center">
      <Nav />
      {newOrderAlert && (
        <div className="w-full max-w-3xl mt-4 px-4">
          <div className="bg-blue-50 border border-blue-300 text-blue-950 rounded-xl p-3 flex items-center justify-between gap-3 shadow-sm">
            <span className="text-sm font-semibold">
              New order #{String(newOrderAlert._id).slice(-6)} received from{" "}
              {newOrderAlert.user?.fullName || "a customer"}!
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => naviagte("/my-orders")}
                className="bg-blue-950 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
              >
                View Orders
              </button>
              <button
                type="button"
                onClick={() => setNewOrderAlert(null)}
                className="text-xs font-bold px-2 cursor-pointer"
              >
                ×
              </button>
            </div>
          </div>
        </div>
      )}
      {!myShopData && (
        <div className="flex justify-center items-center p-4 sm:p-6">
          <div
            className="w-full max-w-md bg-[#8FABD4] shadow-lg rounded-3xl p-6 border
      border-black hover:shadow-xl transition-shadow duration-300"
          >
            <div className="flex flex-col items-center text-center">
              <FaUtensils className="text-black w-16 h-16 sm:w-20 sm:h-20 mb-4" />
              <h2 className="text-xl sm:text-2xl font-bold text-[black] mb-2">
                Add Your Restaurant
              </h2>
              <p className="text-black mb-4 text-sm sm:text-base">
                Join our food delivery platform and reach thousands of hungry
                customers every day.
              </p>
              <button
                className="bg-[#ffcece] text-black px-5 sm:px-6 py-2 rounded-full font-medium shado-md
         hover:bg-[#f97979] transition-colors duration-200"
                onClick={() => naviagte("/create-edit")}
              >
                Get Started
              </button>
            </div>
          </div>
        </div>
      )}

      {myShopData &&
        <div className="w-full flex items-center flex-col gap-6 px-4 sm:px-6">
          <h1 className="text-2xl sm:text-3xl text-black items-center flex  gap-3 mt-8 text-center ">
            <FaUtensils className="text-black w-16 h-16" />
            Welcome to {myShopData.name}
          </h1>

          <div className="bg-[#EFECE3] rounded-lg overflow-hidden border border-black hover:shadow-2xl transition-all duration-300 w-full max-w-3xl relative">
            <div className="absolute top-4 right-4 bg-[#00040a] text-white p-2 rounded-full shadow-md
          hover:bg-blue-950 transition-colors cursor-pointer"
              onClick={() => naviagte("/create-edit")} >
              <FaPen size={25} />

            </div>
            <img
              src={myShopData.image}
              alt={myShopData.name}
              className="w-full h-48 sm:h-64 object-cover"
            />

            <div className="p-4 sm:p-6">
              <h1 className="text-xl  sm:text-2xl font-bold text-[#2a0000] mb-2">{myShopData.name}</h1>
              <p className="text-gray-700 ">{myShopData.city},{myShopData.state}</p>
              <p className="text-gray-700 mb-4">{myShopData.address}</p>
            </div>
          </div>


          {myShopData.items.length == 0 &&

            <div className="flex justify-center items-center p-4 sm:p-6">
              <div
                className="w-full max-w-md bg-[#f8f2ef] shadow-lg rounded-3xl p-6 border
      border-black hover:shadow-xl transition-shadow duration-300"
              >
                <div className="flex flex-col items-center text-center">
                  <FaUtensils className="text-[#2D336B] w-16 h-16 sm:w-20 sm:h-20 mb-4" />
                  <h2 className="text-xl sm:text-2xl font-bold text-[black mb-2">
                    Add Your Food Items
                  </h2>
                  <p className="text-[#2D336B] mb-4 text-sm sm:text-base">
                    Share your delicious creations with our customers by adding them to the menu.
                  </p>
                  <button
                    className="bg-[#ffcece] text-[#2D336B] px-5 sm:px-6 py-2 rounded-full font-medium shado-md
         hover:bg-[#f97979] transition-colors duration-200"
                    onClick={() => naviagte("/add-item")}
                  >
                    Add Food
                  </button>
                </div>
              </div>
            </div>
          }
        </div>}

      {myShopData?.items?.length > 0 && <div className="flex flex-col items-center gap-4 w-full max-w-3xl">
        {myShopData?.items?.map((item, index) => (
          <OwnerItemCard data={item} key={index} />
        ))}</div>}
    </div>
  );
}

export default OwnerDashboard;
