"use strict";

const cloudinary = require("cloudinary").v2;
const logger = require("./logger");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

async function uploadImage(filePath, options = {}) {
  try {
    const result = await cloudinary.uploader.upload(filePath, {
      folder: options.folder || "cafe-system",
      use_filename: true,
      unique_filename: true,
      overwrite: false,
      transformation: options.transformation || [
        { width: 800, height: 600, crop: "limit", quality: "auto" },
      ],
      ...options,
    });
    return { url: result.secure_url, publicId: result.public_id };
  } catch (error) {
    logger.error("Cloudinary upload error:", error);
    throw error;
  }
}

async function deleteImage(publicId) {
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (error) {
    logger.error("Cloudinary delete error:", error);
  }
}

module.exports = { cloudinary, uploadImage, deleteImage };
