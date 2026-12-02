import { useEffect, useRef } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { setLocationStatus, setUserCoordinates } from "../redux/userSlice";
import { serverUrl } from "../App";
import { isValidCoordinate } from "../utils/orderHelpers";

function useUpdateLocation() {
  const dispatch = useDispatch();
  const { userData, socket, socketConnected } = useSelector((state) => state.user);
  const lastSentRef = useRef({ lat: null, lng: null, time: 0 });

  useEffect(() => {
    if (!userData?._id) return;

    if (!navigator?.geolocation) {
      dispatch(
        setLocationStatus({
          error: "Geolocation is not supported by your browser.",
          permission: "unsupported",
        })
      );
      return;
    }

    const sendLocationUpdate = async (lat, lng) => {
      if (!isValidCoordinate(lat, lng)) return;

      const now = Date.now();
      const prev = lastSentRef.current;
      const movedEnough =
        prev.lat === null ||
        Math.abs(prev.lat - lat) > 0.0001 ||
        Math.abs(prev.lng - lng) > 0.0001;

      if (!movedEnough && now - prev.time < 8000) return;

      lastSentRef.current = { lat, lng, time: now };
      dispatch(setUserCoordinates({ lat, lng }));
      dispatch(setLocationStatus({ error: null, permission: "granted" }));

      // Use Socket.IO when connected for delivery partners (updates DB + broadcasts)
      if (userData.role === "deliveryboy" && socket && socketConnected) {
        socket.emit("delivery:locationUpdated", { lat, lng });
        return;
      }

      try {
        await axios.post(
          `${serverUrl}/api/user/update-location`,
          { lat, lng },
          { withCredentials: true }
        );
      } catch (error) {
        console.log(
          "Location update error:",
          error?.response?.data?.message || error.message
        );
      }
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        sendLocationUpdate(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        const isDenied = err.code === 1;
        dispatch(
          setLocationStatus({
            error: isDenied
              ? "Location permission denied. Please allow GPS access in your browser to share live location."
              : err.message || "Unable to fetch current GPS location.",
            permission: isDenied ? "denied" : "error",
          })
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [userData?._id, userData?.role, socket, socketConnected, dispatch]);
}

export default useUpdateLocation;
