import { createSlice } from "@reduxjs/toolkit";

const mapSlice=createSlice({
    name:"user",
    initialState:{
        location:{
            lat:null,
            lng:null
        },
        address:null,
        cartItems:[],
        totlaAmount:0

    },
    reducers:{
        setLocation:(state,action)=>{
            const {lat,lng}=action.payload
            state.location.lat=lat
            state.location.lng=lng
        },
        setAddress:(state,action)=>{
            state.address=action.payload
        }
    }
})
export const {setAddress,setLocation}=mapSlice.actions
export default mapSlice.reducer