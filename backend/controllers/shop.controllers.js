import uploadOnCloudinary from '../util/cloudinary.js'
import Shop from '../models/shop.model.js'


export const createEditShop=async (req,res) => {
    try {
        const {name,city,state,address,latitude,longitude}=req.body
        let image;
        if(req.file){
            console.log(req.file)
            image=await uploadOnCloudinary(req.file.path)
        }
        const numLat = Number(latitude)
        const numLng = Number(longitude)
        const hasValidCoords = latitude !== undefined && longitude !== undefined && latitude !== "" && longitude !== "" && Number.isFinite(numLat) && Number.isFinite(numLng)

        let shop=await Shop.findOne({owner:req.userId})
        if(!shop){
            shop=await Shop.create({
            name,city,state,address,image,owner:req.userId,
            ...(hasValidCoords ? { location: { latitude: numLat, longitude: numLng } } : {})
        })
        }else{
            const updateData = { name, city, state, address, owner: req.userId }
            if(image) updateData.image = image
            if(hasValidCoords) updateData.location = { latitude: numLat, longitude: numLng }
            shop=await Shop.findByIdAndUpdate(shop._id, updateData, {new:true})
        }
        
        await shop.populate("owner items")
        return res.status(201).json(shop)
    } catch (error) {
        return res.status(500).json({message:`create shop error ${error}`})
    }
}

export const getMyShop=async (req,res) => {
    try {
        const shop=await Shop.findOne({owner:req.userId}).populate("owner").populate(
            {
            path:"items",
            options:{sort:{updatedAt:-1}}
        })
        if(!shop){
            return res.status(200).json(null);
        }
        return res.status(200).json(shop)
    } catch (error) {
        return res.status(500).json({message:`get my shop error ${error}`})

    }
    
}


export const getShopByCity=async (req,res) => {
    try {
        const {city}=req.params

        const shops=await Shop.find({
            city:{$regex:new RegExp(`^${city}$`,"i")}
        }).populate('items')
        if(!shops){
            return res.status(401).json({message:"shops not found"})
        }
        return res.status(200).json(shops)
    } catch (error) {
        return res.status(500).json({message:`get shop by city error ${error}`})

    }
}