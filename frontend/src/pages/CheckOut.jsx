import React, { useEffect, useState } from "react";
import { IoIosArrowRoundBack } from "react-icons/io";
import { useNavigate } from "react-router-dom";
import {IoLocationSharp} from "react-icons/io5";
import { IoSearchOutline }from "react-icons/io5";
import { TbCurrentLocation } from "react-icons/tb";
import { MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import { useDispatch, useSelector } from "react-redux";
import "leaflet/dist/leaflet.css";
import { setAddress, setLocation } from "../redux/mapSlice";
import axios from "axios";
import {MdDeliveryDining} from 'react-icons/md'
import { serverUrl } from "../App";
import { FaCreditCard } from "react-icons/fa";
import { FaMobileScreenButton } from "react-icons/fa6";
import { addMyOrder, clearCart } from "../redux/userSlice";
import { FaQrcode, FaCopy, FaCheckCircle } from "react-icons/fa";
import { QRCodeSVG } from "qrcode.react";

function RecenterMap({location}){
  const map=useMap()
  useEffect(() => {
    if(Number.isFinite(Number(location?.lat)) && Number.isFinite(Number(location?.lng))){
      map.setView([location.lat,location.lng],16,{animate:true})
    }
  }, [location?.lat, location?.lng, map])
  return null
}

function CheckOut() {
  const dispatch=useDispatch()
  const navigate = useNavigate();
  const [addressInput,setAddressInput]=useState("")  
  const [paymentMethod,setPaymentMethod]=useState("cod")
  const [loading,setLoading]=useState(false)
  const [paymentError,setPaymentError]=useState("")
  const [upiModalOpen,setUpiModalOpen]=useState(false)
  const [upiOrderData,setUpiOrderData]=useState(null)
  const [upiRefId,setUpiRefId]=useState("")
  const [copied,setCopied]=useState(false)
  const {cartItems,totalAmount,userData}=useSelector((state) => state.user);
  const apiKey=import.meta.env.VITE_GEOAPIKEY
  const { location, address } = useSelector((state) => state.map);

  const deliveryFee=totalAmount>500?0:40
  const amountWithDeliveryFee=totalAmount+deliveryFee

  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const onDragEnd=(e)=>{
    // console.log(e.target._latlng)
    const {lat,lng}=e.target._latlng
    dispatch(setLocation({lat,lng}))
    getAddressByLatLng(lat,lng)

  }

  
  const getCurrentLocation=()=>{
    //  navigator.geolocation.getCurrentPosition(async(position)=>{
    //         const lat=position.coords.latitude
    //         const lng=position.coords.longitude
    const lat=userData?.location?.coordinates[1]
    const lng=userData?.location?.coordinates[0]
            dispatch(setLocation({lat,lng}))
             getAddressByLatLng(lat,lng)
            
     }

  const getAddressByLatLng=async (lat,lng) => {
    try {
      const result=await axios.get(`https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lng}&format=json&apiKey=${apiKey}`)
      // console.log(result?.data?.results[0].address_line2 )
      dispatch(setAddress(result?.data?.results[0].address_line2))
    } catch (error) {
      console.log(error)
    }
  }

  const getLatLngByAddress=async () => {
    try {
      const result=await axios.get(`https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(addressInput)}&apiKey=${apiKey}`)
      const lat=result.data.features[0].properties.lat
      const lng=result.data.features[0].properties.lng
      dispatch(setLocation({lat,lng}))
      getAddressByLatLng(lat,lng)
    } catch (error) {
      console.log(error)
    }
  }

  const handlePlaceOrder=async () => {
    if (!cartItems || cartItems.length === 0) {
      setPaymentError("Your cart is empty");
      return;
    }

    if (!addressInput || !location?.lat || !location?.lng) {
      setPaymentError("Please select complete delivery address");
      return;
    }

    setPaymentError("");
    setLoading(true);

    try {
      const result = await axios.post(`${serverUrl}/api/order/place-order`,{
        paymentMethod,
        deliveryAddress:{
          text:addressInput,
          latitude:location.lat,
          longitude:location.lng
        },
        totalAmount:amountWithDeliveryFee,
        cartItems
      },{withCredentials:true})

      if(paymentMethod==="cod"){
        dispatch(addMyOrder(result.data))
        dispatch(clearCart())
        setLoading(false)
        navigate("/order-placed")
      }else if(paymentMethod==="upi_qr"){
        setUpiOrderData(result.data)
        setUpiModalOpen(true)
        setLoading(false)
      }else{
        const orderId=result.data.orderId
        const razorOrder=result.data.razorOrder
        await openRazorPayWindow(orderId,razorOrder)
      }

    } catch (error) {
      console.error("Order placement error:", error)
      setLoading(false)
      setPaymentError(error.response?.data?.message || "Failed to place order. Please try again.")
    } 
  }

  const handleVerifyUpiPayment = async () => {
    if (!upiOrderData?.orderId) return;
    setLoading(true);
    setPaymentError("");
    try {
      const result = await axios.post(
        `${serverUrl}/api/order/verify-upi-payment`,
        {
          orderId: upiOrderData.orderId,
          upiRefId: upiRefId.trim() || undefined,
        },
        { withCredentials: true }
      );
      dispatch(addMyOrder(result.data));
      dispatch(clearCart());
      setLoading(false);
      setUpiModalOpen(false);
      navigate("/order-placed");
    } catch (error) {
      console.error("UPI verification error:", error);
      setLoading(false);
      setPaymentError(
        error.response?.data?.message || "Payment verification failed. Please try again."
      );
    }
  };

  const handleCancelUpiModal = async () => {
    if (upiOrderData?.orderId) {
      try {
        await axios.post(
          `${serverUrl}/api/order/payment-failed`,
          { orderId: upiOrderData.orderId },
          { withCredentials: true }
        );
      } catch (err) {
        console.error("Cleanup unpaid order error:", err);
      }
    }
    setUpiModalOpen(false);
    setUpiOrderData(null);
    setLoading(false);
    setPaymentError("UPI payment was cancelled.");
  };

  const openRazorPayWindow = async (orderId, razorOrder) => {
    const isLoaded = await loadRazorpayScript();
    if (!isLoaded || !window.Razorpay) {
      setLoading(false);
      setPaymentError("Failed to load Razorpay payment gateway. Please check your connection.");
      return;
    }

    const key = import.meta.env.VITE_RAZORPAY_KEY_ID;
    if (!key) {
      setLoading(false);
      setPaymentError("Razorpay Key ID is missing in frontend environment variables.");
      return;
    }

    const options = {
      key,
      amount: razorOrder.amount,
      currency: razorOrder.currency || "INR",
      name: "QuickBite",
      description: "Order Payment",
      order_id: razorOrder.id,
      prefill: {
        name: userData?.fullName || "",
        email: userData?.email || "",
        contact: userData?.mobile || "",
      },
      theme: {
        color: "#172554",
      },
      config: {
        display: {
          blocks: {
            upi: {
              name: "Pay using UPI / QR",
              instruments: [
                {
                  method: "upi",
                  flows: ["qr", "intent", "collect"]
                }
              ]
            },
            other: {
              name: "Cards & NetBanking",
              instruments: [
                { method: "card" },
                { method: "netbanking" },
                { method: "wallet" }
              ]
            }
          },
          sequence: ["block.upi", "block.other"],
          preferences: {
            show_default_blocks: true
          }
        }
      },
      handler: async function (response) {
        setLoading(true);
        try {
          const result = await axios.post(
            `${serverUrl}/api/order/verify-payment`,
            {
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature,
              orderId,
            },
            { withCredentials: true }
          );
          dispatch(addMyOrder(result.data));
          dispatch(clearCart());
          setLoading(false);
          navigate("/order-placed");
        } catch (error) {
          console.error("Payment verification failed:", error);
          setLoading(false);
          setPaymentError(
            error.response?.data?.message || "Payment verification failed. Please contact support."
          );
        }
      },
      modal: {
        ondismiss: async function () {
          console.log("Razorpay payment modal closed by user");
          setLoading(false);
          try {
            await axios.post(
              `${serverUrl}/api/order/payment-failed`,
              { orderId },
              { withCredentials: true }
            );
          } catch (err) {
            console.error("Cleanup unpaid order error:", err);
          }
          setPaymentError("Payment was cancelled. You can try again or select Cash on Delivery.");
        },
      },
    };

    try {
      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", async function (response) {
        console.error("Razorpay payment failed:", response.error);
        setLoading(false);
        try {
          await axios.post(
            `${serverUrl}/api/order/payment-failed`,
            { orderId, reason: response.error?.description },
            { withCredentials: true }
          );
        } catch (err) {
          console.error("Cleanup unpaid order error:", err);
        }
        setPaymentError(
          `Payment failed: ${response.error?.description || "Transaction declined"}. Please try again.`
        );
      });
      rzp.open();
    } catch (err) {
      console.error("Razorpay open error:", err);
      setLoading(false);
      setPaymentError("Failed to open Razorpay payment window. Please try again.");
    }
  };
  useEffect(()=>{
    setAddressInput(address)
  },[address])



  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-6">
      <div
        className="absolute top-[20px] left-[20px] z-[10]"
        onClick={() => navigate("/")}
      >
 <IoIosArrowRoundBack
          size={45}
          className="text-red-950 cursor-pointer"
        />      </div>
      <div className="w-full max-w-[900px] bg-white rounded-2xl shadow-xl p-6 space-y-6">
        <h1 className="text-2xl font-bold text-gray-800">CheckOut</h1>
        <section>
          <h2>
            <IoLocationSharp className="text-[#310202]" />
            Delivery Location
          </h2>
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              className="flex-1 border border-gray-300 rounded-lg p-2 text-sm 
                            focus:outline-none focus:ring-2 focus:ring-[#07193d]"
              placeholder="Enter Your Delivery Address"
              value={addressInput} onChange={(e)=>setAddressInput(e.target.value)}
            />
            <button className="bg-black hover:bg-[#0c40aa] text-white px-3 py-2 rounded-lg flex items-center justify-center cursor-pointer"
            onClick={getLatLngByAddress}>
              <IoSearchOutline size={17} />
            </button>
            <button className="bg-blue-500 hover:bg-blue-800 text-white px-3 py-2 rounded-lg flex items-center justify-center cursor-pointer"
            onClick={getCurrentLocation}>
              <TbCurrentLocation size={17} />
            </button>
          </div>

          <div className="rounded-xl border overflow-hidden">
            <div className="h-64 w-full flex items-center justify-center">
              <MapContainer
                className={"w-full h-full"}
                center={[
                  Number.isFinite(Number(location?.lat)) ? Number(location.lat) : 20.5937,
                  Number.isFinite(Number(location?.lng)) ? Number(location.lng) : 78.9629,
                ]}
                zoom={16}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <RecenterMap location={location}/>
                {Number.isFinite(Number(location?.lat)) && Number.isFinite(Number(location?.lng)) && (
                  <Marker position={[location.lat, location.lng]} draggable eventHandlers={{dragend:onDragEnd}}/>
                )}
              </MapContainer>
            </div>
          </div>
        </section>

{/* payment section */}
        <section>
          <h2 className="font-semibold text-lg mb-3 text-gray-800">Payment Method</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

            {/* COD */}
            <div className={`flex items-center gap-3 rounded-xl border p-4 text-left transition cursor-pointer
              ${paymentMethod==="cod"?"border-[#380c04] bg-orange-50 shadow ring-2 ring-orange-300":"border-gray-200 hover:bg-gray-50"}`}
              onClick={()=>setPaymentMethod("cod")}>

                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-100">
                  <MdDeliveryDining className='text-green-600 text-xl'/>
                </span>
                <div>
                  <p className="font-medium text-gray-800">Cash On Delivery</p>
                  <p className="text-xs text-gray-500">Pay when food arrives</p>
                </div>
            </div>

            {/* UPI QR Code */}
            <div className={`flex items-center gap-3 rounded-xl border p-4 text-left transition cursor-pointer
              ${paymentMethod==="upi_qr"?"border-purple-800 bg-purple-50 shadow ring-2 ring-purple-300":"border-gray-200 hover:bg-gray-50"}`}
              onClick={()=>setPaymentMethod("upi_qr")}>

                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-100">
                  <FaQrcode className='text-purple-700 text-xl'/>
                </span>
                <div>
                  <p className="font-medium text-gray-800">Scan UPI QR Code</p>
                  <p className="text-xs text-gray-500">GPay, PhonePe, Paytm, BHIM</p>
                </div>
            </div>

            {/* Cards / Netbanking */}
            <div className={`flex items-center gap-3 rounded-xl border p-4 text-left transition cursor-pointer
              ${paymentMethod==="online"?"border-blue-900 bg-blue-50 shadow ring-2 ring-blue-300":"border-gray-200 hover:bg-gray-50"}`}
              onClick={()=>setPaymentMethod("online")}>

                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100">
                  <FaCreditCard className='text-blue-700 text-lg'/>
                </span>

                <div>
                  <p className="font-medium text-gray-800">Cards / NetBanking</p>
                  <p className="text-xs text-gray-500">Razorpay Gateway</p>
                </div>
            </div>

          </div>
        </section>

{/* order summary */}
<section>
  <h2 className="text-lg font-semibold mb-3 text-gray-800  ">Order Summary</h2>

  <div className="rounded-xl border bg-gray-50 p-4 space-y-2">
    {cartItems.map((item,index)=>(
      <div key={index} className=" flex justify-between text-sm text-gray-500">
        <span>{item.name} x {item.quantity}</span>
        <span>₹{item.price*item.quantity}</span>
      </div>
    ))}
    <hr  className="border-gray-400 my-2"/>

    <div  className="flex justify-between text-sm text-gray-600">
      <span>Subtotal</span>
      <span>{totalAmount}</span>
    </div>
    <div  className="flex justify-between text-sm text-gray-600">
      <span>Delivery Fee</span>
      <span>{deliveryFee==0?"Free":deliveryFee}</span>
    </div>

    <div className="text-black flex justify-between text-lg font-bold pt-2 ">
        <span>Total</span>
      <span>{amountWithDeliveryFee}</span>
    </div>
  </div>
</section>

{paymentError && (
  <div className="bg-red-50 border border-red-300 text-red-700 px-4 py-2 rounded-xl text-sm font-medium text-center">
    {paymentError}
  </div>
)}

<button 
  className="w-full bg-blue-950 cursor-pointer hover:bg-blue-800 disabled:opacity-50 text-white py-3 rounded-xl font-semibold transition"
  onClick={handlePlaceOrder}
  disabled={loading || cartItems.length === 0}
>
  {loading ? "Processing..." : (
    paymentMethod === "cod" 
      ? "Place Order (COD)" 
      : paymentMethod === "upi_qr"
        ? `Scan UPI QR & Pay ₹${amountWithDeliveryFee}`
        : `Pay ₹${amountWithDeliveryFee} via Razorpay`
  )}
</button>

{/* UPI QR Modal */}
{upiModalOpen && upiOrderData && (
  <div className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
    <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 text-center relative border border-gray-100 max-h-[95vh] overflow-y-auto">
      {/* Close button */}
      <button
        onClick={handleCancelUpiModal}
        disabled={loading}
        className="absolute top-4 right-4 text-gray-400 hover:text-black text-2xl font-bold cursor-pointer"
      >
        &times;
      </button>

      <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-purple-100 text-purple-700 mb-2">
        <FaQrcode size={24} />
      </div>

      <h3 className="text-xl font-bold text-gray-900">Scan & Pay with any UPI App</h3>
      <p className="text-xs text-gray-500 mt-1">
        Scan the QR code with Google Pay, PhonePe, Paytm, or BHIM
      </p>

      <div className="text-3xl font-extrabold text-blue-950 my-2">
        ₹{amountWithDeliveryFee}
      </div>

      {/* QR Code Container */}
      <div className="bg-white p-4 rounded-2xl inline-block border-2 border-dashed border-purple-300 shadow-md my-1">
        <QRCodeSVG
          value={`upi://pay?pa=${upiOrderData.upiId || 'quickbite@upi'}&pn=${encodeURIComponent(upiOrderData.merchantName || 'QuickBite')}&am=${amountWithDeliveryFee}&cu=INR&tn=${encodeURIComponent(`QuickBite Order #${upiOrderData.orderId.slice(-6)}`)}`}
          size={200}
          level="H"
          includeMargin={true}
        />
      </div>

      {/* Supported UPI Apps */}
      <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-gray-600 mt-2">
        <span className="bg-gray-100 px-2 py-0.5 rounded-md">Google Pay</span>
        <span className="bg-gray-100 px-2 py-0.5 rounded-md">PhonePe</span>
        <span className="bg-gray-100 px-2 py-0.5 rounded-md">Paytm</span>
        <span className="bg-gray-100 px-2 py-0.5 rounded-md">BHIM</span>
        <span className="bg-gray-100 px-2 py-0.5 rounded-md">Cred</span>
      </div>

      {/* UPI ID copy */}
      <div className="mt-3 flex items-center justify-between bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 text-xs">
        <span className="text-gray-700 font-mono font-medium truncate">{upiOrderData.upiId || 'quickbite@upi'}</span>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(upiOrderData.upiId || 'quickbite@upi');
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="ml-2 font-bold text-purple-700 hover:text-purple-900 flex items-center gap-1 cursor-pointer shrink-0"
        >
          <FaCopy size={11} />
          {copied ? "Copied!" : "Copy UPI ID"}
        </button>
      </div>

      {/* Mobile Pay Link button (opens directly in UPI apps on phones) */}
      <a
        href={`upi://pay?pa=${upiOrderData.upiId || 'quickbite@upi'}&pn=${encodeURIComponent(upiOrderData.merchantName || 'QuickBite')}&am=${amountWithDeliveryFee}&cu=INR&tn=${encodeURIComponent(`QuickBite Order #${upiOrderData.orderId.slice(-6)}`)}`}
        className="block sm:hidden mt-3 w-full bg-purple-700 text-white font-semibold py-2.5 rounded-xl text-sm hover:bg-purple-800 transition"
      >
        Open in UPI App on this Phone
      </a>

      {/* Optional UTR / Reference ID */}
      <div className="mt-3 text-left">
        <label className="text-xs font-medium text-gray-700 block mb-1">
          UPI Reference / Transaction ID (Optional)
        </label>
        <input
          type="text"
          placeholder="e.g. 12-digit UTR from payment receipt"
          value={upiRefId}
          onChange={(e) => setUpiRefId(e.target.value)}
          className="w-full border border-gray-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-purple-600"
        />
      </div>

      {/* Action Buttons */}
      <div className="mt-4 flex gap-3">
        <button
          type="button"
          onClick={handleCancelUpiModal}
          disabled={loading}
          className="flex-1 py-2.5 rounded-xl border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-100 transition cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleVerifyUpiPayment}
          disabled={loading}
          className="flex-1 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold hover:bg-green-700 disabled:opacity-50 transition cursor-pointer flex items-center justify-center gap-1"
        >
          {loading ? "Verifying..." : (
            <>
              <FaCheckCircle size={14} />
              <span>I Have Paid</span>
            </>
          )}
        </button>
      </div>
    </div>
  </div>
)}

      </div>
    </div>
  );
}

export default CheckOut;
