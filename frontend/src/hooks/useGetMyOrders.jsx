import { useEffect } from "react";
import axios from "axios";
import { serverUrl } from "../App";
import { useDispatch, useSelector } from "react-redux";
import { setMyOrders } from "../redux/userSlice";

function useGetMyOrders() {
  const dispatch = useDispatch();
  const { userData } = useSelector((state) => state.user);

  useEffect(() => {
    if (!userData?._id || userData.role === "deliveryboy") {
      return;
    }

    const fetchOrders = async () => {
      try {
        const result = await axios.get(`${serverUrl}/api/order/my-orders`, {
          withCredentials: true,
        });
        dispatch(setMyOrders(result.data));
      } catch (error) {
        console.log("Fetch my orders error:", error?.response?.data?.message || error.message);
      }
    };

    fetchOrders();
  }, [userData?._id, userData?.role, dispatch]);
}

export default useGetMyOrders;
