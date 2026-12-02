import React from "react";
import { useNavigate } from "react-router-dom";
import {
  STATUS_BADGE_CLASSES,
  formatOrderStatus,
} from "../utils/orderHelpers";
import axios from "axios";
import { serverUrl } from "../App";

function UserOrderCard({ data }) {
  const navigate = useNavigate();
  // const [selectedRating,setSelectedRating]=React.useState({})


  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // const handleRating=async(itemId,rating)=>{
  //   try{
  //     const result=await axios.post(`${serverUrl}/api/item/rating`,{itemId,rating},{withCredentials:true})
  //     if(result.data.success){
  //       setSelectedRating((prev)=>({...prev,[itemId]:rating}))
  //     }
  //   }catch(error){
  //     console.log("rating error",error)
  //   }
  // }
  const primaryStatus = data.shopOrders?.[0]?.status;

  return (
    <div className="bg-white rounded-xl shadow p-4 space-y-4 border border-gray-200">
      <div className="flex justify-between border-b pb-2">
        <div>
          <p className="font-semibold">Order #{String(data._id).slice(-6)}</p>
          <p className="text-sm text-gray-500">Date: {formatDate(data.createdAt)}</p>
        </div>

        <div className="text-right space-y-1">
          {data.paymentMethod === "cod" ? (
            <p className="text-sm font-bold text-black">COD</p>
          ) : data.paymentMethod === "upi_qr" ? (
            <p className="text-sm font-bold text-black">
              UPI QR: {data.payment ? "PAID" : "PENDING"}
            </p>
          ) : (
            <p className="text-sm font-bold text-black">
              ONLINE: {data.payment ? "PAID" : "PENDING"}
            </p>
          )}
          <span
            className={`inline-block text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
              STATUS_BADGE_CLASSES[primaryStatus] || "bg-gray-100 text-gray-800"
            }`}
          >
            {formatOrderStatus(primaryStatus)}
          </span>
        </div>
      </div>

      {data.shopOrders?.map((shopOrder, index) => (
        <div
          className="border rounded-lg font-semibold bg-white space-y-3 p-3"
          key={shopOrder._id || index}
        >
          <div className="flex justify-between items-center">
            <p>{shopOrder.shop?.name || "Restaurant"}</p>
            {shopOrder.estimatedDeliveryTime &&
              !["delivered", "cancelled"].includes(shopOrder.status) && (
                <span className="text-xs text-blue-900 bg-blue-50 px-2 py-0.5 rounded-full">
                  Est. ~20 min delivery
                </span>
              )}
          </div>

          <div className="flex space-x-4 overflow-x-auto pb-2">
            {shopOrder.shopOrderItems?.map((item, idx) => (
              <div
                className="flex-shrink-0 w-40 border rounded-lg p-2 bg-white"
                key={idx}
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
{/* 
                {shopOrder.status=="delivered"&& <div className='flex space-x-1 mt-1'>{ [1,2,3,4,5].map((star) => (
                  <button
                    className={`text-lg ${selectedRating[item.item._id] >= star ? "text-yellow-400" : "text-gray-300"}`}
                    onClick={() => handleRating(item.item._id, star)}
                  >
                    ★
                  </button>
                ))}</div>} */}
              </div>
            ))}
          </div>

          <div className="flex justify-between items-center border-t pt-2 p-2">
            <p className="font-semibold">Subtotal: ₹{shopOrder.subtotal}</p>
            <span className="text-sm font-semibold text-green-800">
              {formatOrderStatus(shopOrder.status)}
            </span>
          </div>
        </div>
      ))}

      <div className="flex justify-between items-center border-t pt-2">
        <p className="font-semibold">
          Total: ₹{data.totalAmount ?? data.totalAmout}
        </p>
        <button
          className="bg-blue-900 cursor-pointer text-white px-4 py-2 rounded-full text-sm font-semibold hover:bg-blue-950 transition"
          onClick={() => navigate(`/track-order/${data._id}`)}
        >
          Track Order
        </button>
      </div>
    </div>
  );
}

export default UserOrderCard;
