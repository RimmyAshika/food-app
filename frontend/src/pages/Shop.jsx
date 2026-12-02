import React, { use } from 'react'
import { serverUrl } from '../App'
import axios from 'axios'
import { useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { useEffect } from 'react'
import { FaStore, FaUtensils } from 'react-icons/fa'
import { FaA, FaLocationDot } from 'react-icons/fa6'
import FoodCard from '../components/FoodCard'
import { IoIosArrowRoundBack } from "react-icons/io";

const Shop = () => {
    const {shopId}=useParams()
    const [items,setItems]=useState([])
    const [shop,setShop]=useState([])
    const navigate=useNavigate()

    const handleShop=async () => {
        try {
            const result=await axios.get(`${serverUrl}/api/item/get-by-shop/${shopId}`,{withCredentials:true})
            setShop(result.data.shop)
            setItems(result.data.items)
        } catch (error) {
            console.log(error)
        }
    }
    useEffect(()=>{
        handleShop()
    },[shopId])
  return (
    <div className='min-h-screen bg-gray-50'>
      
         <div
                className="absolute top-[20px] left-[20px] z-[10]"
                onClick={() => navigate("/")}
              >
         <IoIosArrowRoundBack
                  size={45}
                  className="text-white cursor-pointer"
                />      </div>
        {shop && 
        <div className='relative w-full md:h-80 lg:h-96'>
            <img src={shop.image} alt="" className='w-full h-full object-cover'/>
            <div className='absolute insert-0 bg-gradient-to-b from-black/70 to-black/30 flex flex-col justify-center items-center text-center px-4'>
            <FaStore className='text-white text-4xl mb-3 drop-shadow-md'/>
            <h1 className='text-3xl md:text-xl font-extrabold text-white drop-shadow-lg'>
                {shop.name}</h1>
                <div className="flex items-center">
                <FaLocationDot size={15} color='red'/>
               
                <p className='text-black-400 font-medium text-md mt-[10px] '>{shop.address}</p>
                </div>
                 </div>
            </div>}

            <div className="max-w-7xl mx-auto px-6 py-10">
                <h2 className='flex items-center justify-center gap-3 text-3xl font-bold mb-10 text-gray-800 '>
                    <FaUtensils color='red'/>Our Menu
                </h2>
                
                {items.length>0?(
                 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                            {items.map((item)=>(<FoodCard key={item._id} data={item}/>))}
                    </div>
                ):(
                    <p className='text-center text-gray-500 text-xl'>No items available</p>
                )}
            </div>
    </div>
  )
}

export default Shop




// // import React from "react";
// // // import Nav from "./Nav";
// import { useSelector } from "react-redux";
// // import { FaUtensils, FaPen } from "react-icons/fa6";
// // import { useNavigate } from "react-router-dom";
// // import OwnerItemCard from "./OwnerItemCard";

// function OwnerDashboard() {
//   const { myShopData } = useSelector((state) => state.owner);
//   const navigate = useNavigate();

//   return (
//     <div className="w-full min-h-screen bg-white flex flex-col items-center">
//       {/* <Nav /> */}

//       {!myShopData && (
//         <div className="flex justify-center items-center w-full p-4 sm:p-6">
//           <div className="w-full max-w-md bg-[#8FABD4] shadow-lg rounded-3xl p-6 border border-black hover:shadow-xl transition-shadow duration-300">
//             <div className="flex flex-col items-center text-center">
//               <FaUtensils className="text-black w-16 h-16 sm:w-20 sm:h-20 mb-4" />

//               <h2 className="text-xl sm:text-2xl font-bold text-black mb-2">
//                 Add Your Restaurant
//               </h2>

//               <p className="text-black mb-4 text-sm sm:text-base">
//                 Join our food delivery platform and reach thousands of hungry
//                 customers every day.
//               </p>

//               <button
//                 className="bg-[#ffcece] text-black px-6 py-2 rounded-full font-medium shadow-md hover:bg-[#f97979] transition-colors duration-200"
//                 onClick={() => navigate("/create-edit")}
//               >
//                 Get Started
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

    //   {myShopData && (
    //     <div className="w-full flex flex-col items-center gap-6 px-4 sm:px-6 py-6">

    //       {/* Restaurant Heading */}
    //       <h1 className="text-2xl sm:text-3xl text-black font-semibold flex items-center justify-center gap-3 text-center">
    //         <FaUtensils className="w-8 h-8 sm:w-10 sm:h-10" />
    //         Welcome to {myShopData.name}
    //       </h1>

    //       {/* Restaurant Card */}
    //       <div className="bg-[#EFECE3] rounded-lg overflow-hidden border border-black hover:shadow-2xl transition-all duration-300 w-full max-w-3xl relative">

    //         <button
    //           className="absolute top-4 right-4 bg-[#00040a] text-white p-3 rounded-full shadow-md hover:bg-blue-950 transition-colors"
    //           onClick={() => navigate("/create-edit")}
    //         >
    //           <FaPen size={20} />
    //         </button>

    //         <img
    //           src={myShopData.image}
    //           alt={myShopData.name}
    //           className="w-full h-48 sm:h-64 object-cover"
    //         />

    //         <div className="p-4 sm:p-6">
    //           <h2 className="text-xl sm:text-2xl font-bold text-[#2a0000] mb-2">
    //             {myShopData.name}
    //           </h2>

    //           <p className="text-gray-700">
    //             {myShopData.city}, {myShopData.state}
    //           </p>

    //           <p className="text-gray-700 mb-4">
    //             {myShopData.address}
    //           </p>
    //         </div>
    //       </div>

//           {/* Empty Items */}
//           {myShopData.items?.length === 0 && (
//             <div className="flex justify-center items-center w-full p-4 sm:p-6">
//               <div className="w-full max-w-md bg-[#f8f2ef] shadow-lg rounded-3xl p-6 border border-black hover:shadow-xl transition-shadow duration-300">

//                 <div className="flex flex-col items-center text-center">
//                   <FaUtensils className="text-[#2D336B] w-16 h-16 sm:w-20 sm:h-20 mb-4" />

//                   <h2 className="text-xl sm:text-2xl font-bold text-black mb-2">
//                     Add Your Food Items
//                   </h2>

//                   <p className="text-[#2D336B] mb-4 text-sm sm:text-base">
//                     Share your delicious creations with our customers by adding them to the menu.
//                   </p>

//                   <button
//                     className="bg-[#ffcece] text-[#2D336B] px-6 py-2 rounded-full font-medium shadow-md hover:bg-[#f97979] transition-colors duration-200"
//                     onClick={() => navigate("/add-item")}
//                   >
//                     Add Food
//                   </button>
//                 </div>
//               </div>
//             </div>
//           )}

//           {/* Food Items */}
//           {myShopData.items?.length > 0 && (
//             <div className="flex flex-col items-center gap-4 w-full max-w-3xl">
//               {myShopData.items.map((item) => (
//                 <OwnerItemCard data={item} key={item._id} />
//               ))}
//             </div>
//           )}

//         </div>
//       )}
//     </div>
//   );
// }

// export default OwnerDashboard;
