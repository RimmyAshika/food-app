import React from 'react'

function CategoryCard({category,image,onClick}) {
  return (
    <div className='w-[120px] h-[120px] md:w-[180px] md:h-[180px] rounded-2xl border-2 border-[#310202] shrink-0 
    overflow-hidden from-[#FFF2F2]  to-[#A9B5DF]  shadow-xl shadow-gray-200 hover:shadow-lg transition-shadow relative '
    onClick={onClick}>
        <img src={image} className='w-full h-full object-center transform hover:scale-110 transition-transform duration-300'/>
        <div className='absolute bottom-0 w-full left-0 bg-white bg-opacity-95 px-3 py-1 rounded-t-xl text-center shadow text-sm font-medium text-gray-800 backdrop-blur'>
            {category}
        </div>
    </div>
  )
} 

export default CategoryCard