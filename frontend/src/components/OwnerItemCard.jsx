import React from 'react'
import { useNavigate } from 'react-router-dom'
import { FaPen, FaTrashAlt } from 'react-icons/fa'
import { serverUrl } from '../App'
import { useDispatch } from 'react-redux'
import axios from 'axios'
import { setMyShopData } from '../redux/ownerSlice'

function OwnerItemCard({ data }) {
    const navigate = useNavigate()
    const dispatch = useDispatch()
    const handleDeleteItem = async () => {
        try {
            const result = await axios.get(`${serverUrl}/api/item/delete/${data._id}`,
                { withcredentials: true })
            dispatch(setMyShopData(result.data))
        } catch (error) {
            console.log(error)
        }
    }
    return (
        <div className='flex bg-[#EFECE3] rounded-lg shado-md  mt-3 mb-5 overflow-hidden border border-black w-full max-w-2xl'>
            <div className='w-36  flex-shrink-0 bg-gray-500 '>
                <img src={data.image} alt="" className='w-full h-full object-cover' />
            </div>
            <div className='flex flex-col justify-between p-3 flex-1'>
                <div>
                    <h2 className='text-base font-bold text-[#310202] '>{data.name}</h2>
                    <p> <span className='font-medium text-gray-70'>Category:</span>{data.category}</p>
                    <p><span className='font-medium text-gray-70'>Food Type:</span>{data.foodType}</p>
                </div>
                <div className='flex items-center justify-between'>
                    <div className='text-black font-bold'>{data.price}</div>
                    <div className='flex items-center gap-2'>
                        <div className='p-2 rounded-full hover:bg-[#ff42d]/10 text-[#310202] cursor-pointer' onClick={() => navigate(`/edit-item/${data._id}`)}>
                            <FaPen size={16} />
                        </div>

                        <div className='p-2 rounded-full hover:bg-[#ff42d]/10 text-[#310202] cursor-pointer'
                            onClick={handleDeleteItem}>
                            <FaTrashAlt size={16} />
                        </div>

                    </div>
                </div>
            </div>
            <div>

            </div>
        </div>
    )
}

export default OwnerItemCard