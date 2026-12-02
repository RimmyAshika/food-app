import React, { useState } from 'react'
import { FaDrumstickBite, FaShoppingCart } from 'react-icons/fa'
import { FaLeaf, FaMinus, FaPlus, FaRegStar } from 'react-icons/fa6'
import { FaStar } from 'react-icons/fa6'
import { addToCart } from '../redux/userSlice'
import { useDispatch, useSelector } from 'react-redux'

function FoodCard({ data }) {
    const [quantity, setQuantity] = useState(0)
    const dispatch = useDispatch()
    const { cartItems } = useSelector(state => state.user)
    const [rating, setRating] = useState(useState(data.rating?.average || 0))

    const renderStars = (ratingValue = 0) => {
        const stars = [];
        for (let i = 1; i <= 5; i++) {
            stars.push(
                <span key={i}
                    onClick={() => setRating(i)
                    }
                    className='cursor-pointer'>
                    {i <= ratingValue ?
                        (
                            <FaStar className='text-yellow-500 text-lg' />
                        ) : (
                            <FaRegStar className='text-yellow-500 text-lg' />
                        )}
                </span>
            )
        }
        return stars

    }

    const handleIncrease = () => {
        const newQty = quantity + 1
        setQuantity(newQty)
    }

    const handleDecrease = () => {
        if (quantity > 0) {
            const newQty = quantity - 1
            setQuantity(newQty)
        }
    }

    return (
        <div className='w-[250px] rounded-2xl border-2 border-[#01040a] from-[#FFF2F2] relative to-[#A9B5DF]  shadow-md overflow-hidden hover:shadow-xl transition-all duration-300 flex flex-col'>
            <div className='relative w-full h-[170px] flex justify-center items-center bg-white'>
                <div className='absolute top-3 right-3 bg-white rounded-full p-1 shadow'>
                    {data.foodType == "veg" ? <FaLeaf className='text-green-600 text-lg' /> : <FaDrumstickBite className='text-red-600 text-lg' />}

                </div>
                <img src={data.image} className='w-full h-full object-cover transition-transform duration-300 hover:scale-150' />
            </div>

            <div className='flex-1 flex flex-col p-4'>
                <h1 className='font-semibold text-gray-900 text-base truncate'>{data.name}</h1>

                <div className='flex items-center gap-1 mt-1'>
                    {renderStars(rating)}
                    <span className='text-xs text-gray-500 '>
                        {rating}
                    </span>

                </div>
            </div>

            <div className='flex items-center justify-between mt-auto pt-3'>
                <span className='font-bold text-gray-900 text-lg '>
                    {data.price}
                </span>

                <div className='flex items-center border rounded-full overflow-hidden shadow-sm'>

                    <button className='px-2 py-1 hover:bg-gray-100 transition cursor-pointer' onClick={handleDecrease}>
                        <FaMinus size={12} />
                    </button>

                    <span>{quantity}</span>
                    <button className='px-2 py-1 hover:bg-gray-100 transition cursor-pointer' onClick={handleIncrease}>
                        <FaPlus size={12} />
                    </button>

                    <button className={`${cartItems.some(i => i.id == data._id) ? "bg-gray-800" : "bg-orange-600"}text-white px-3 py-2 transition-colors cursor-pointer`}
                        onClick={() => {
                            quantity > 0 ? dispatch(addToCart({
                                id: data._id,
                                name: data.name,
                                price: data.price,
                                image: data.image,
                                shop: data.shop,
                                quantity,
                                foodType: data.foodType
                            })) : null
                        }}>
                        <FaShoppingCart size={16} />
                    </button>

                </div>
            </div>
        </div>
    )
}

export default FoodCard