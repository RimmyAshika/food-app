import React, { useEffect, useState,useRef } from 'react'
import Nav from './Nav'
import CategoryCard from './CategoryCard'
import { FaCircleChevronLeft } from 'react-icons/fa6'
import { FaCircleChevronRight } from 'react-icons/fa6'
import { current } from '@reduxjs/toolkit'
import { useSelector } from 'react-redux'
import FoodCard from './FoodCard'
import { categories}  from '../category.js'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'

function UserDashboard(){
  const {currentCity,shopInMyCity,itemsInMyCity,searchItems}=useSelector(state=>state.user)
  const cateScrollRef=useRef() 
  const shopScrollRef=useRef()
  const [showLeftCateButton,setShowLeftCateButton]=useState(false)
  const [showRightCateButton,setShowRightCateButton]=useState(false)
  const [showLeftShopButton,setShowLeftShopButton]=useState(false)
  const [showRightShopButton,setShowRightShopButton]=useState(false)
  const [updatedItemsList,setUpdatedItemsList]=useState([])

  const navigate=useNavigate()

  const handleFilterByCategory=(category)=>{
    if(category=="All"){
      setUpdatedItemsList(itemsInMyCity)
    }else{
      const filteredList=itemsInMyCity.filter(i=>i.category===category)
      setUpdatedItemsList(filteredList)
    }
  }
  useEffect(()=>{
    setUpdatedItemsList(itemsInMyCity)
  },[itemsInMyCity])

  const updateButton=(ref,setLeftButton,setRightButton)=>{
   const element=ref.current
   if(element){
    setLeftButton(element.scrollLeft>0)
    // console.log("clientWidth",element.clientWidth)
    // console.log("scrollWidth",element.scrollWidth)
    // console.log("scrollLeft",element.scrollLeft)
    setRightButton(element.scrollLeft+element.clientWidth<element.scrollWidth)

   } 
  }
  const scrollHandler=(ref,direction)=>{
    if(ref.current){
      ref.current.scrollBy({
        left:direction=="left"?-200:200 ,    //200 pixels value
        behavior:"smooth"
      })
    }
  }


 

  useEffect(()=>{
    if(cateScrollRef.current){
          updateButton(cateScrollRef,setShowLeftCateButton,setShowRightCateButton)
           updateButton(shopScrollRef,setShowLeftShopButton,setShowRightShopButton)

          cateScrollRef.current.addEventListener('scroll',()=>(
            updateButton(cateScrollRef,setShowLeftCateButton,setShowRightCateButton)
          ))
              shopScrollRef.current.addEventListener('scroll',()=>(
            updateButton(shopScrollRef,setShowLeftShopButton,setShowRightShopButton)
          ))
          
    }

    return ()=>
      {cateScrollRef?.current?.removeEventListener("scroll",()=>{
      updateButton(cateScrollRef,setShowLeftCateButton,setShowRightCateButton)
    })
    {shopScrollRef?.current?.removeEventListener("scroll",()=>{
     updateButton(shopScrollRef,setShowLeftShopButton,setShowRightShopButton)
    })}
  }
       
  },[])

  return (
    <div className='w-screen min-h-screen flex flex-col gap-5 items-center bg-white  overflow-x-auto'>
      <Nav/>

      {searchItems && searchItems.length>0 && (
        <div className='w-full max-w-6xl flex flex-col gap-5 items-start p-5
        bg-white shadow-md rounded-2xl mt-4'>
          <h1 className='text-gray-900 text-2xl sm:text-3xl border-b border-gray-200 pb-2 font-semibold'>Search Results</h1>
          <div>{searchItems.map((item)=>(
            <FoodCard key={item._id} data={item}/>)
          )}</div>
          </div>
      )}

      <div className='w-full max-w-6xl flex flex-col gap-5 items-start p-[10px]'>

        <h1 className='text-black text-2xl sm:text-3xl'>Inspiration for your first order</h1>

        <div className='w-full relative'>
          {showLeftCateButton && <button className='absolute left-0 top-1/2 -translate-y-1/2 bg-[#080000] text-[#ffffff] hover:text-white 
          p-2 rounded-full shadow-lg hover:bg-[#851804] z-10 cursor-pointer' 
          onClick={()=>scrollHandler(cateScrollRef,"left")}>
            <FaCircleChevronLeft />
          </button>}

          
          <div className='w-full flex overflow-x-auto gap-4 pb-2 ' ref={cateScrollRef}>
            {categories.map((cate,index)=>(
            <CategoryCard category={cate.category} image={cate.image} key={index}
            onClick={()=>handleFilterByCategory(cate.category)}/>
          ))}
          </div>

          {showRightCateButton && <button className='absolute right-0 top-1/2 -translate-y-1/2 bg-black text-white hover:text-white 
          p-2 rounded-full shadow-lg hover:bg-[#851804] z-10 cursor-pointer' onClick={()=>scrollHandler(cateScrollRef,"right")}>
            <FaCircleChevronRight/>
          </button>}
             
        </div>
      </div>

      <div className='w-full max-w-6xl flex flex-col gap-5 items-start p-[10px] '>
        <h1 className='text-black text-2xl sm:text-3xl'>Best Shop in {currentCity}</h1>
        <div className='w-full relative'>
          {showLeftShopButton && <button className='absolute left-0 top-1/2 -translate-y-1/2 bg-[#310202] text-white 
          p-2 rounded-full shadow-lg hover:bg-[#e64528] z-10' 
          onClick={()=>scrollHandler(shopScrollRef,"left")}>
            <FaCircleChevronLeft />
          </button>}

          
          <div className='w-full flex overflow-x-auto gap-4 pb-2 '
           ref={shopScrollRef}>
            {shopInMyCity?.map((shop,index)=>(
             <CategoryCard category={shop.name} image={shop.image} key={index}
             onClick={()=>navigate(`/shop/${shop._id}`)}/>
          ))}
          </div>

          {showRightShopButton && <button className='absolute right-0 top-1/2 -translate-y-1/2 bg-[#310202]
           text-white p-2 rounded-full shadow-lg
            hover:bg-[#e64528] z-10' onClick={()=>scrollHandler(shopScrollRef,"right")}>
            <FaCircleChevronRight/>
          </button>}
                   
        </div>
      </div>

      <div className='w-full max-w-6xl flex flex-col gap-5 items-start p-[10px]'>
        <h1 className='text-black text-2xl sm:text-3xl'>
          Suggested Food Items
        </h1>

        <div className='w-full h-auto flex flex-wrap gap-[20px] justify-center'>
          {updatedItemsList?.map((item,index)=>(
            <FoodCard key={index} data={item}/>
          ))}

        </div>
      </div>
      
      </div>
  
  )
}

export default UserDashboard