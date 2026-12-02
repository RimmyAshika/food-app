import axios from "axios";
import React, { useState } from "react";
import { FaUtensils } from "react-icons/fa6";
import { IoIosArrowRoundBack } from "react-icons/io";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import { serverUrl } from "../App";
import { setMyShopData } from "../redux/ownerSlice";
import { useEffect } from "react";
import { ClipLoader } from "react-spinners";

function EditItem() {
  const navigate = useNavigate();
  const { myShopData } = useSelector((state) => state.owner);
  const { itemId } = useParams();
  const [currentItem, setCurrentItem] = useState(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState(0);
  const [frontendImage, setFrontendImage] = useState("");
  const [backendImage, setBackendImage] = useState(null);
  const [category, setCategory] = useState("");
  const [foodType, setFoodType] = useState("");
  const [loading, setLoading] = useState(false);
  const categories = [
    "Snacks",
    "Main course",
    "Desserts",
    "Pizza",
    "Burgers",
    "South Indian",
    "North Indian",
    "Biryani",
    "Chinese",
    "Others",
  ];

  const dispatch = useDispatch();

  const handleImage = (e) => {
    const file = e.target.files[0];
    setBackendImage(file);
    setFrontendImage(URL.createObjectURL(file));
  };
  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true)
    try {
      const formData = new FormData();
      formData.append("name", name);
      formData.append("category", category);
      formData.append("foodType", foodType);
      formData.append("price", price);

      if (backendImage) {
        formData.append("image", backendImage);
      }

      const result = await axios.post(
        `${serverUrl}/api/item/edit-item/${itemId}`,
        formData,
        { withCredentials: true }
      );
      dispatch(setMyShopData(result.data));
      console.log(result.data);
      setLoading(false);
      navigate("/");
    } catch (error) {
      console.log(error);
      setLoading(false);
    }
  };
  useEffect(() => {
    const handleGetItemById = async () => {
      try {
        const result = await axios.get(
          `${serverUrl}/api/item/get-by-id/${itemId}`,
          { withCredentials: true }
        );
        setCurrentItem(result.data);
      } catch (error) {
        console.log(error);
      }
    };
    handleGetItemById();
  }, [itemId]);

  useEffect(() => {
    setName(currentItem?.name || "");
    setPrice(currentItem?.price || 0);
    setCategory(currentItem?.category || "");
    setFoodType(currentItem?.foodType || "");
    setFrontendImage(currentItem?.image || "");
  }, [currentItem]);
  return (
    <div className="flex justify-center flex-col items-center bg-[#fefcfd] p-6  min-h-screen">
      <div
        className="absolute top-[20px] left-[20px] z-[10] mb-[10px] "
        onClick={() => navigate("/")}
      >
        <IoIosArrowRoundBack
          size={45}
          className="text-red-950 cursor-pointer"
        />
      </div>
      <div className="max-w-lg w-full bg-[#f7ecf0] shadow-lg rounded-2xl p-6 border-2 ">
        <div className="flex flex-col items-center mb-6">
          <div className="bg-[d492a9] p-4 rounded-full mb-4">
            <FaUtensils className="text-[#310202] w-16 h-16" />
          </div>
          <div className="text-3xl font-extrabold text-black">Edit Food</div>
        </div>

        <form onSubmit={handleSubmit}>
          <div>
            <label className=" block text-sm font-medium  text-black mt-3 mb-1">
              Name
            </label>
            <input
              type="text"
              placeholder="Enter Item Name"
              className=" w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-orange-800"
              onChange={(e) => setName(e.target.value)}
              value={name}
            />
          </div>

          <div>
            <label className=" block text-sm mt-3  font-medium text-black mb-1">
              Food Image
            </label>
            <input
              type="file"
              placeholder="choose a image"
              accept="image/*"
              className=" w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-orange-800"
              onChange={handleImage}
            />
            {frontendImage && (
              <div className="mt-4">
                <img
                  src={frontendImage}
                  alt=""
                  className="w-full h-48 object-cover rounded-lg border"
                />
              </div>
            )}
          </div>

          <div>
            <div>
              <label className=" block text-sm font-medium  text-black mt-3 mb-1">
                price
              </label>
              <input
                type="number"
                placeholder="0"
                className=" w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-orange-800"
                onChange={(e) => setPrice(e.target.value)}
                value={price}
              />
            </div>

            <div>
              <label className=" block text-sm font-medium  text-black mt-3 mb-1">
                Select Catgeory
              </label>
              <select
                className=" w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-orange-800"
                onChange={(e) => setCategory(e.target.value)}
                value={category}
              >
                <option value="">Select Category</option>
                {categories.map((cate, index) => (
                  <option value={cate} key={index}>
                    {cate}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className=" block text-sm font-medium  text-black mt-3 mb-1">
                Select Food Type
              </label>
              <select
                className=" w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-orange-800"
                onChange={(e) => setFoodType(e.target.value)}
                value={foodType}
              >
                <option value="veg">Veg</option>
                <option value="non-veg">Non-Veg</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="w-full mt-2 hover:bg-[#2f2e65] text-white shadow-md hover:shadow-lg px-6 py-3 rounded-full bg-[#323f7e] cursor-pointer font-semibold transition-al
        l text-2xl duration-200"
            disabled={loading}>
            {loading ? <ClipLoader size={2} color="white" /> : "Save"}
          
          </button>
        </form>
      </div>
    </div>
  );
}

export default EditItem;
