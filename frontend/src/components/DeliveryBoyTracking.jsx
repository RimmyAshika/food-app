import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import scooterImg from "../assets/scooter.png";
import homeImg from "../assets/home.png";
import shopImg from "../assets/shop.png";
import { isValidCoordinate } from "../utils/orderHelpers";

const deliveryBoyIcon = new L.Icon({
  iconUrl: scooterImg,
  iconSize: [40, 40],
  iconAnchor: [20, 40],
  popupAnchor: [0, -36],
});

const customerIcon = new L.Icon({
  iconUrl: homeImg,
  iconSize: [38, 38],
  iconAnchor: [19, 38],
  popupAnchor: [0, -34],
});

const shopIcon = new L.Icon({
  iconUrl: shopImg,
  iconSize: [38, 38],
  iconAnchor: [19, 38],
  popupAnchor: [0, -34],
});

function MapViewportController({ points, fitKey }) {
  const map = useMap();
  const lastFitKeyRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [map]);

  useEffect(() => {
    if (!points.length) return;
    if (lastFitKeyRef.current === fitKey) return;
    lastFitKeyRef.current = fitKey;

    if (points.length === 1) {
      map.setView(points[0], 15, { animate: true });
    } else {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 16, animate: true });
    }
  }, [map, points, fitKey]);

  return null;
}

const approxDistanceMeters = (a, b) => {
  if (!a || !b) return Infinity;
  const dLat = (a[0] - b[0]) * 111000;
  const dLng = (a[1] - b[1]) * 111000 * Math.cos((a[0] * Math.PI) / 180);
  return Math.sqrt(dLat * dLat + dLng * dLng);
};

function DeliveryBoyTracking({ data }) {
  const apiKey = import.meta.env.VITE_GEOAPIKEY;
  const status = data?.shopOrder?.status || data?.status || "assigned";

  const deliveryBoyLat = data?.deliveryBoyLocation?.lat;
  const deliveryBoyLng = data?.deliveryBoyLocation?.lng;
  const customerLat = data?.customerLocation?.lat ?? data?.deliveryAddress?.latitude;
  const customerLng = data?.customerLocation?.lng ?? data?.deliveryAddress?.longitude;
  const shopLat = data?.shopLocation?.lat ?? data?.shop?.location?.latitude;
  const shopLng = data?.shopLocation?.lng ?? data?.shop?.location?.longitude;

  const hasDeliveryBoy = isValidCoordinate(deliveryBoyLat, deliveryBoyLng);
  const hasCustomer = isValidCoordinate(customerLat, customerLng);
  const hasShop = isValidCoordinate(shopLat, shopLng);

  const deliveryBoyPos = useMemo(
    () => (hasDeliveryBoy ? [Number(deliveryBoyLat), Number(deliveryBoyLng)] : null),
    [hasDeliveryBoy, deliveryBoyLat, deliveryBoyLng]
  );
  const customerPos = useMemo(
    () => (hasCustomer ? [Number(customerLat), Number(customerLng)] : null),
    [hasCustomer, customerLat, customerLng]
  );
  const shopPos = useMemo(
    () => (hasShop ? [Number(shopLat), Number(shopLng)] : null),
    [hasShop, shopLat, shopLng]
  );

  const allPoints = useMemo(() => {
    const pts = [];
    if (shopPos) pts.push(shopPos);
    if (deliveryBoyPos) pts.push(deliveryBoyPos);
    if (customerPos) pts.push(customerPos);
    return pts;
  }, [shopPos, deliveryBoyPos, customerPos]);

  const isPickedUpOrOut = ["picked up", "out of delivery"].includes(status);

  // Determine active primary route endpoints based on order status
  const primaryRouteEndpoints = useMemo(() => {
    if (isPickedUpOrOut) {
      if (deliveryBoyPos && customerPos) return { from: deliveryBoyPos, to: customerPos };
      if (shopPos && customerPos) return { from: shopPos, to: customerPos };
      return null;
    }
    // Before pickup: Delivery boy -> Restaurant (or Restaurant -> Customer if boy GPS missing)
    if (deliveryBoyPos && shopPos) return { from: deliveryBoyPos, to: shopPos };
    if (deliveryBoyPos && customerPos) return { from: deliveryBoyPos, to: customerPos };
    if (shopPos && customerPos) return { from: shopPos, to: customerPos };
    return null;
  }, [isPickedUpOrOut, deliveryBoyPos, shopPos, customerPos]);

  const [roadRoute, setRoadRoute] = useState(null);
  const lastRouteFetchRef = useRef({
    from: null,
    to: null,
    phase: null,
    time: 0,
  });

  useEffect(() => {
    if (!primaryRouteEndpoints) {
      setRoadRoute(null);
      return;
    }

    const { from, to } = primaryRouteEndpoints;
    const phase = isPickedUpOrOut ? "to_customer" : "to_shop";
    const last = lastRouteFetchRef.current;
    const now = Date.now();

    const shouldRefetch =
      last.phase !== phase ||
      approxDistanceMeters(last.from, from) > 150 ||
      approxDistanceMeters(last.to, to) > 150 ||
      now - last.time > 30000;

    if (!shouldRefetch) return;

    if (!apiKey) {
      setRoadRoute([from, to]);
      lastRouteFetchRef.current = { from, to, phase, time: now };
      return;
    }

    let cancelled = false;
    lastRouteFetchRef.current = { from, to, phase, time: now };

    const fetchRoute = async () => {
      try {
        const url = `https://api.geoapify.com/v1/routing?waypoints=${from[0]},${from[1]}|${to[0]},${to[1]}&mode=drive&apiKey=${apiKey}`;
        const res = await axios.get(url, { timeout: 6000 });
        const coords = res.data?.features?.[0]?.geometry?.coordinates;
        if (!cancelled && Array.isArray(coords) && coords.length > 0) {
          // Geoapify returns MultiLineString [[[lng, lat], ...]] or LineString [[lng, lat], ...]
          const lineCoords = Array.isArray(coords[0]?.[0]) ? coords.flat() : coords;
          const latLngPath = lineCoords
            .filter((pt) => Array.isArray(pt) && pt.length >= 2)
            .map(([lng, lat]) => [lat, lng]);
          if (latLngPath.length >= 2) {
            setRoadRoute(latLngPath);
            return;
          }
        }
        if (!cancelled) setRoadRoute([from, to]);
      } catch {
        if (!cancelled) setRoadRoute([from, to]);
      }
    };

    fetchRoute();
    return () => {
      cancelled = true;
    };
  }, [primaryRouteEndpoints, isPickedUpOrOut, apiKey]);

  if (allPoints.length === 0) {
    return (
      <div className="w-full h-[360px] mt-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 flex flex-col items-center justify-center p-6 text-center text-gray-600">
        <p className="font-semibold text-gray-800">Map Coordinates Unavailable</p>
        <p className="text-xs mt-1 max-w-sm">
          Waiting for valid GPS coordinates from the delivery partner, restaurant, or delivery address.
        </p>
      </div>
    );
  }

  const initialCenter = deliveryBoyPos || shopPos || customerPos;
  const fitKey = `${isPickedUpOrOut ? "post" : "pre"}-${hasShop}-${hasDeliveryBoy}-${hasCustomer}`;
  const secondaryLine =
    !isPickedUpOrOut && shopPos && customerPos && deliveryBoyPos
      ? [shopPos, customerPos]
      : isPickedUpOrOut && shopPos && deliveryBoyPos
        ? [shopPos, deliveryBoyPos]
        : null;

  return (
    <div className="w-full h-[380px] relative mt-3 rounded-xl overflow-hidden shadow-md border border-gray-200 bg-gray-100">
      <MapContainer
        className="w-full h-full z-0"
        center={initialCenter}
        zoom={14}
        scrollWheelZoom={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapViewportController points={allPoints} fitKey={fitKey} />

        {shopPos && (
          <Marker position={shopPos} icon={shopIcon}>
            <Popup>
              <div className="text-xs">
                <p className="font-bold">{data?.shop?.name || data?.shopName || "Restaurant"}</p>
                {data?.shop?.address && <p>{data.shop.address}</p>}
              </div>
            </Popup>
          </Marker>
        )}

        {deliveryBoyPos && (
          <Marker position={deliveryBoyPos} icon={deliveryBoyIcon}>
            <Popup>
              <div className="text-xs">
                <p className="font-bold">
                  {data?.deliveryBoyName || "Delivery Partner"} (Live)
                </p>
                <p>
                  {deliveryBoyPos[0].toFixed(5)}, {deliveryBoyPos[1].toFixed(5)}
                </p>
              </div>
            </Popup>
          </Marker>
        )}

        {customerPos && (
          <Marker position={customerPos} icon={customerIcon}>
            <Popup>
              <div className="text-xs">
                <p className="font-bold">{data?.customerName || "Customer Location"}</p>
                {data?.deliveryAddress?.text && <p>{data.deliveryAddress.text}</p>}
              </div>
            </Popup>
          </Marker>
        )}

        {roadRoute && roadRoute.length >= 2 && (
          <Polyline positions={roadRoute} color="#1d4ed8" weight={5} opacity={0.85} />
        )}

        {secondaryLine && (
          <Polyline
            positions={secondaryLine}
            color="#6b7280"
            weight={3}
            dashArray="6 8"
            opacity={0.7}
          />
        )}
      </MapContainer>

      {/* Route & Marker Legend */}
      <div className="absolute bottom-2 left-2 z-[400] bg-white/95 backdrop-blur-sm rounded-lg px-3 py-1.5 shadow text-[11px] flex flex-wrap items-center gap-3 border border-gray-200">
        {shopPos && <span className="font-medium text-gray-800">🏪 Restaurant</span>}
        {deliveryBoyPos ? (
          <span className="font-medium text-blue-800">🛵 Delivery Partner (Live)</span>
        ) : (
          <span className="font-medium text-amber-700">🛵 Driver GPS Pending</span>
        )}
        {customerPos && <span className="font-medium text-green-800">🏠 Customer</span>}
        <span className="text-gray-500 border-l pl-2">
          Route: {isPickedUpOrOut ? "Driver → Customer" : "Driver → Restaurant"}
        </span>
      </div>
    </div>
  );
}

export default DeliveryBoyTracking;
