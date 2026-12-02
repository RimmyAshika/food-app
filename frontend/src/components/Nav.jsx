import React, { useEffect, useState } from "react";
import { IoIosSearch } from "react-icons/io";
import { FaLocationDot } from "react-icons/fa6";
import { FiShoppingCart } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { ImCross } from "react-icons/im";
import axios from "axios";
import { serverUrl } from "../App";
import { setSearchItems, setUserData } from "../redux/userSlice";
import { signOutWithSupabase } from "../services/supabaseAuth";
import { FaPlus } from "react-icons/fa";
import { TbReceipt2 } from "react-icons/tb";
import { IoFastFood } from "react-icons/io5";
import { useNavigate } from "react-router-dom";

function Nav() {
  const { userData, currentCity, cartItems } = useSelector((state) => state.user);
  const { myShopData } = useSelector((state) => state.owner)
  const [showInfo, setShowInfo] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState("")

  const dispatch = useDispatch();
  const navigate = useNavigate();
  const handleLogOut = async () => {
    try {
      await axios.get(`${serverUrl}/api/auth/signout`, {
        withCredentials: true,
      });
      await signOutWithSupabase();
      dispatch(setUserData(null));
    } catch (error) {
      console.log("Log out error:", error);
      await signOutWithSupabase();
      dispatch(setUserData(null));
    }
  };


  const handleSearchItems = async () => {
    try {
      const result = await axios.get(`${serverUrl}/api/item/search-items?query=${query}&city=${currentCity}`,
        { withCredentials: true })
      dispatch(setSearchItems(result.data))
    } catch (error) {
      console.log(error)
    }
  }

  useEffect(() => {
    if (query) {
      handleSearchItems()
    } else {
      dispatch(setSearchItems(null))
    }
  }, [query])
  return (
    <div
      className="w-full h-[74px] text-black flex items-center justify-between
    md:justify-center gap-[30px] px-[20px] fixed top-0 z-[9999] bg-blue-950 overflow-visible ">

      {showSearch && userData.role == "user" &&
        <div
          className="w-[40%] h-[74px]  shadow-xl rounded-3xl items-center gap-[20px] flex
         fixed top-[80px] left-[5%] md:hidden">
          <div className="flex items-center w-[30%] overflow-hidden gap-[10px] px-[10px] border-r-[2px] border-black">
            <FaLocationDot size={30} className=" " />
            <div className="w-[80%] truncate ">{currentCity}</div>
          </div>
          <div className="w-[80%] flex items-center gap-[10px]">
            <IoIosSearch size={30} className="text-white md:text-black" />

            <input
              type="text"
              placeholder="Search Delicious Food..."
              className="px-[10px] text-gray-700 outline-0 w-full"
              onChange={(e) => setQuery(e.target.value)} value={query}
            />
          </div>
        </div>
      }

      <h1 className="text-3xl  font-bold mb-2 text-white "
      >QuickBite</h1>
      {userData.role == "user" &&
        <div className="mb-w-[60%] lg:w-[40%] h-[44px] bg-[#F9DFDF] shadow-xl rounded-3xl items-center gap-[20px] hidden md:flex">
          <div className="flex items-center w-[30%] overflow-hidden gap-[10px] px-[10px] border-r-[2px] border-black">
            <FaLocationDot size={30} className=" text-black" />
            <div className="w-[80%] truncate ">{currentCity}</div>
          </div>
          <div className="w-[80%] flex items-center gap-[10px]">
            <IoIosSearch size={30} className="text-white md:text-black" />
            <input
              type="text"
              placeholder="Search Delicious Food..."
              className="px-[10px] text-gray-700 outline-0 "
              onChange={(e) => setQuery(e.target.value)} value={query}
            />
          </div>
        </div>
      }

      <div className="flex items-center gap-4">
        {userData.role == "user" &&
          (showSearch ?
            <ImCross
              size={30}
              className="text-white md:text-black md:hidden"
              onClick={() => setShowSearch(false)}
            /> :

            <IoIosSearch
              size={30}
              className="text-white md:text-black md:hidden"
              onClick={() => setShowSearch(true)}
            />
          )}

        {userData.role == "owner" ?
          <>
            {myShopData && <>
              <button
                className="hidden md:flex items-center gap-1 p-5 cursor-pointer 
             text-white"
                onClick={() => navigate("/add-item")}>
                <FaPlus size={30} />
                <span className="text-2xl">Add Food Items</span>
              </button>
              <button
                className=" md:hidden flex items-center p-2 cursor-pointer  
             text-white"
                onClick={() => navigate("/add-item")}>
                <FaPlus size={30} />
              </button></>}
            <div className="hidden md:flex items-center gap-2 cursor-pointer relative px-3 rounded-lg py-1   text-white font-semibold"
              onClick={() => navigate("/my-orders")}>
              <IoFastFood size={30} />
              <span className="text-2xl">My Orders</span>
            </div>
            <div className="md:hidden flex items-center gap-2 cursor-pointer relative px-3 rounded-lg py-1  text-black font-medium"
              onClick={() => navigate("/my-orders")}>
              <TbReceipt2 size={35} />
            </div>
          </>
          : (
            <>
              {userData.role == "user" &&

                <div className=" md:flex items-center gap-2 cursor-pointer relative px-3 rounded-full py-3 font-semibold bg-[#F9DFDF] "
                  onClick={() => navigate("/cart")}>
                  <FiShoppingCart size={25} className="text-black " />
                  <span className="absolute right-[9px] top-[-2px] text-black">
                    {cartItems.length}
                  </span>
                </div>
              }
              {userData.role == "user" && (
                <button className="hidden md:block px-3 py-1 rounded-3xl bg-[#F9DFDF] text-lg font-medium cursor-pointer"
                  onClick={() => navigate("/my-orders")}>
                  My Orders
                </button>
              )}
            </>
          )}

        <div
          className="w-[50px] h-[50px] rounded-full flex items-center justify-center bg-[#F9DFDF] text-black text-[30px]  shadow-xl font-semibold cursor-pointer"
          onClick={() => setShowInfo((prev) => !prev)}
        >
          {userData?.fullName.slice(0, 1)}
        </div>
        {showInfo &&
          <div className={`fixed top-[80px] right-[10px] 
            ${userData.role == "deliveryboy" ? "md:right-[20%] lg:right-[45%] " : " md:right-[10%] lg:right-[25%]"}
             w-[180px] bg-blue-100 shadow-2xl 
          rounded-3xl p-[20px] flex flex-col gap-[10px] z-[9999]`}>

            <div className="text-17px] font-semibold  ">{userData.fullName}</div>

            {userData.role == "user" &&
              <div className="md:hidden text-black font-semibold hover:underline cursor-pointer"
                onClick={() => navigate("/my-orders")}>
                My Orders
              </div>
            }

            <div
              className="text-black font-semibold cursor-pointer hover:underline"
              onClick={handleLogOut}
            >
              Log Out
            </div>
          </div>
        }
      </div>
    </div>
  );
}
export default Nav;
