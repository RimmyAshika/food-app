import axios from "axios";
import React, {useState } from "react";
import { FaUtensils } from "react-icons/fa6";
import { IoIosArrowRoundBack } from "react-icons/io";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { serverUrl } from "../App";
import { setMyShopData } from "../redux/ownerSlice";
import { ClipLoader } from "react-spinners";

function CreateEditShop() {
  const navigate = useNavigate();
  const { myShopData } = useSelector((state) => state.owner);
  const { currentCity, currentState, currentAddress } = useSelector((state) => state.user);
  const { location } = useSelector((state) => state.map);
  const apiKey = import.meta.env.VITE_GEOAPIKEY;

  
  const [name,setName]=useState(myShopData?.name ||"")
    const [address,setAddress]=useState(myShopData?.address ||currentAddress)
    const [city,setCity]=useState(myShopData?.city || currentCity)
    const [state,setState]=useState(myShopData?.state || currentState)

    const [frontendImage,setFrontendImage]=useState(myShopData?.image || null)
    const [backendImage,setBackendImage]=useState(null)
   const [loading,setLoading]=useState(false)
    const dispatch=useDispatch()

    const handleImage=(e)=>{
        const file=e.target.files[0]
        setBackendImage(file)
        setFrontendImage(URL.createObjectURL(file))
    }
    const handleSubmit=async (e) => {
        e.preventDefault()
        setLoading(true)
        try{
            const formData=new FormData()
            formData.append("name",name)
            formData.append("city",city)
            formData.append("state",state)
            formData.append("address",address)
            if(backendImage){
                formData.append("image",backendImage)
            }

            let shopLat = myShopData?.location?.latitude ?? location?.lat ?? null
            let shopLng = myShopData?.location?.longitude ?? location?.lng ?? null

            if (apiKey && (address || city)) {
                try {
                    const query = [address, city, state].filter(Boolean).join(", ")
                    const geoRes = await axios.get(
                        `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(query)}&apiKey=${apiKey}`
                    )
                    const coords = geoRes.data?.features?.[0]?.properties
                    if (coords?.lat && coords?.lon) {
                        shopLat = coords.lat
                        shopLng = coords.lon
                    }
                } catch (geoErr) {
                    console.log("Shop geocode fallback:", geoErr.message)
                }
            }

            if (Number.isFinite(Number(shopLat)) && Number.isFinite(Number(shopLng))) {
                formData.append("latitude", String(shopLat))
                formData.append("longitude", String(shopLng))
            }
      
        const result=await axios.post(`${serverUrl}/api/shop/create-edit`,formData,
            {withCredentials:true})
            dispatch(setMyShopData(result.data))
            console.log(result.data)
          setLoading(false)
          navigate("/")
    }catch(error){
        console.log(error)
        setLoading(false)
    }
    }

  return (
    <div className="flex justify-center flex-col items-center p-6 bg-[#fefcfd] min-h-screen">
      <div
        className="absolute top-[20px] left-[20px] z-[10] mb-[10px] "
        onClick={() => navigate("/")}
      >
 <IoIosArrowRoundBack
          size={45}
          className="text-red-950 cursor-pointer"
        />      </div>
      <div className="max-w-lg w-full bg-[#f7ecf0] shadow-lg rounded-2xl p-6 border-2 ">
        <div className="flex flex-col items-center mb-6">
          <div className="bg-[d492a9] p-4 rounded-full mb-4">
            <FaUtensils className="text-[#310202] w-16 h-16" />
          </div>
          <div className="text-3xl font-extrabold text-black">
            {myShopData ? "Edit Shop" : "Add Shop"}
          </div>
        </div>
      
      <form onSubmit={handleSubmit}>
        <div>
          <label className=" block text-sm font-medium  text-black mt-3 mb-1">
            Name
          </label>
          <input
            type="text"
            placeholder="Enter Shop Name"
            className=" w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-orange-800"
          onChange={(e)=>setName(e.target.value)}
          value={name}
          />
        </div>

        <div>
          <label className=" block text-sm mt-3  font-medium text-black mb-1">
            Shop Image
          </label>
          <input
            type="file"
            placeholder="choose a image"
            accept="image/*"
            className=" w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-orange-800"
          onChange={handleImage}
          />
          {frontendImage &&
           <div className="mt-4">
            <img src={frontendImage} alt="" className="w-full h-48 object-cover rounded-lg border" />
          </div>}
         
        </div>

        <div className="grid grid-cols-1 mt-3  md:grid-cols-2 gap-4">
          <div>
            <label className=" block text-sm font-medium text-black mb-1">
              City
            </label>
            <input
              type="text"
              placeholder="City"
              className=" w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-orange-800"
            
             onChange={(e)=>setCity(e.target.value)}
          value={city}/>
          </div>
          <div>
            <label className=" block text-sm font-medium text-black mb-1">
              State
            </label>
            <input
              type="text"
              placeholder="State"
              className=" w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-orange-800"
             onChange={(e)=>setState(e.target.value)}
          value={state}/>
          </div>
        </div>

        <div>
          <label className=" block text-sm mt-3  font-medium text-black mb-1">
            Address
          </label>
          <input
            type="text"
            placeholder="Enter Shop Address"
            className=" w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-orange-800"
          
           onChange={(e)=>setAddress(e.target.value)}
          value={address}/>
        </div>

        <button type="submit"
        className="w-full mt-2 hover:bg-[#2f2e65] bg-[#323f7e] text-white shadow-md hover:shadow-lg px-6 py-3 rounded-full  cursor-pointer font-semibold transition-all 
        text-2xl duration-200"
        disabled={loading}>
          {loading?<ClipLoader size={20} color="white"/>:"Save"}
        </button>
        
      </form>
      </div>
    </div>
  );
}

export default CreateEditShop;
