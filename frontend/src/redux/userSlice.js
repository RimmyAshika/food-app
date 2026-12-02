import { createSlice } from "@reduxjs/toolkit";

const userSlice = createSlice({
  name: "user",
  initialState: {
    userData: null,
    currentCity: null,
    currentState: null,
    currentAddress: null,
    shopInMyCity: null,
    itemsInMyCity: null,
    cartItems: [],
    totalAmount: 0,
    myOrders: [],
    searchItems: null,
    socket: null,
    socketConnected: false,
    locationError: null,
    locationPermission: "prompt",
  },
  reducers: {
    setUserData: (state, action) => {
      state.userData = action.payload;
    },
    setUserCoordinates: (state, action) => {
      const { lat, lng } = action.payload || {};
      if (state.userData && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
        state.userData = {
          ...state.userData,
          location: {
            type: "Point",
            coordinates: [Number(lng), Number(lat)],
          },
        };
      }
    },
    setLocationStatus: (state, action) => {
      const { error = null, permission = "prompt" } = action.payload || {};
      state.locationError = error;
      state.locationPermission = permission;
    },
    setCurrentCity: (state, action) => {
      state.currentCity = action.payload;
    },
    setCurrentState: (state, action) => {
      state.currentState = action.payload;
    },
    setCurrentAddress: (state, action) => {
      state.currentAddress = action.payload;
    },
    setShopInMyCity: (state, action) => {
      state.shopInMyCity = action.payload;
    },
    setItemsInMyCity: (state, action) => {
      state.itemsInMyCity = action.payload;
    },
    setSocket: (state, action) => {
      state.socket = action.payload;
    },
    setSocketConnected: (state, action) => {
      state.socketConnected = Boolean(action.payload);
    },
    addToCart: (state, action) => {
      const cartItem = action.payload;
      const existingItem = state.cartItems.find((i) => i.id == cartItem.id);
      if (existingItem) {
        existingItem.quantity += cartItem.quantity;
      } else {
        state.cartItems.push(cartItem);
      }
      state.totalAmount = state.cartItems.reduce(
        (sum, i) => sum + i.price * i.quantity,
        0
      );
    },
    updateQuantity: (state, action) => {
      const { id, quantity } = action.payload;
      const item = state.cartItems.find((i) => i.id == id);
      if (item) {
        item.quantity = quantity;
      }
      state.totalAmount = state.cartItems.reduce(
        (sum, i) => sum + i.price * i.quantity,
        0
      );
    },
    removeCartItem: (state, action) => {
      state.cartItems = state.cartItems.filter((i) => i.id !== action.payload);
      state.totalAmount = state.cartItems.reduce(
        (sum, i) => sum + i.price * i.quantity,
        0
      );
    },
    clearCart: (state) => {
      state.cartItems = [];
      state.totalAmount = 0;
    },
    setMyOrders: (state, action) => {
      state.myOrders = action.payload;
    },
    addMyOrder: (state, action) => {
      const incoming = action.payload;
      if (!incoming?._id) return;
      const exists = state.myOrders.some((o) => String(o._id) === String(incoming._id));
      if (!exists) {
        state.myOrders = [incoming, ...state.myOrders];
      }
    },
    updateOrderStatus: (state, action) => {
      const { orderId, shopId, shopOrderId, status, assignedDeliveryBoy, estimatedDeliveryTime } =
        action.payload;
      const order = state.myOrders.find((o) => String(o._id) === String(orderId));
      if (!order) return;

      const matchesShopOrder = (so) => {
        if (!so) return false;
        if (shopOrderId && String(so._id) === String(shopOrderId)) return true;
        if (shopId && String(so.shop?._id || so.shop) === String(shopId)) return true;
        return false;
      };

      const applyPatch = (so) => {
        if (status) so.status = status;
        if (assignedDeliveryBoy !== undefined) so.assignedDeliveryBoy = assignedDeliveryBoy;
        if (estimatedDeliveryTime !== undefined)
          so.estimatedDeliveryTime = estimatedDeliveryTime;
      };

      if (Array.isArray(order.shopOrders)) {
        const shopOrder = order.shopOrders.find(matchesShopOrder);
        if (shopOrder) applyPatch(shopOrder);
      } else if (matchesShopOrder(order.shopOrders)) {
        applyPatch(order.shopOrders);
      }
    },
    updateRealtimeOrderStatus: (state, action) => {
      const {
        orderId,
        shopId,
        shopOrderId,
        status,
        assignedDeliveryBoy,
        estimatedDeliveryTime,
        deliveryOtp,
        otpExpires,
        otpSent,
        deliveredAt,
        cancelledAt,
        cancellationReason,
        statusHistory,
      } = action.payload || {};

      const order = state.myOrders.find((o) => String(o._id) === String(orderId));
      if (!order) return;

      const matchShopOrder = (so) => {
        if (!so) return false;
        if (shopOrderId && String(so._id) === String(shopOrderId)) return true;
        if (shopId && String(so.shop?._id || so.shop) === String(shopId)) return true;
        return false;
      };

      const applyUpdate = (shopOrder) => {
        if (status) shopOrder.status = status;
        if (assignedDeliveryBoy !== undefined)
          shopOrder.assignedDeliveryBoy = assignedDeliveryBoy;
        if (estimatedDeliveryTime !== undefined)
          shopOrder.estimatedDeliveryTime = estimatedDeliveryTime;
        if (deliveryOtp !== undefined) shopOrder.deliveryOtp = deliveryOtp;
        if (otpExpires !== undefined) shopOrder.otpExpires = otpExpires;
        if (otpSent !== undefined) shopOrder.otpSent = otpSent;
        if (deliveredAt !== undefined) shopOrder.deliveredAt = deliveredAt;
        if (cancelledAt !== undefined) shopOrder.cancelledAt = cancelledAt;
        if (cancellationReason !== undefined)
          shopOrder.cancellationReason = cancellationReason;
        if (statusHistory !== undefined) shopOrder.statusHistory = statusHistory;
        if (status === "delivered" || status === "cancelled") {
          shopOrder.deliveryOtp = null;
          shopOrder.otpExpires = null;
          shopOrder.otpSent = false;
        }
      };

      if (Array.isArray(order.shopOrders)) {
        const shopOrder = order.shopOrders.find(matchShopOrder);
        if (shopOrder) applyUpdate(shopOrder);
      } else if (matchShopOrder(order.shopOrders)) {
        applyUpdate(order.shopOrders);
      }
    },
    setSearchItems: (state, action) => {
      state.searchItems = action.payload;
    },
  },
});

export const {
  setUserData,
  setUserCoordinates,
  setLocationStatus,
  setCurrentAddress,
  setCurrentCity,
  setCurrentState,
  setShopInMyCity,
  setItemsInMyCity,
  addToCart,
  updateQuantity,
  removeCartItem,
  clearCart,
  setMyOrders,
  addMyOrder,
  updateOrderStatus,
  setSearchItems,
  setSocket,
  setSocketConnected,
  updateRealtimeOrderStatus,
} = userSlice.actions;

export default userSlice.reducer;
