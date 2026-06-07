"use strict";

const cloudinary = require("cloudinary").v2;
const streamifier = require("streamifier");
const logger = require("./logger");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure:     true,
});

/**
 * Upload from a file PATH (local disk — dev only fallback)
 */
async function uploadFromPath(filePath, options = {}) {
  const result = await cloudinary.uploader.upload(filePath, buildOptions(options));
  return { url: result.secure_url, publicId: result.public_id };
}

/**
 * Upload from a memory BUFFER (works on Vercel, Railway, Render, Docker)
 * This is the primary upload method.
 */
function uploadFromBuffer(buffer, options = {}) {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      buildOptions(options),
      (error, result) => {
        if (error) return reject(error);
        resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    streamifier.createReadStream(buffer).pipe(uploadStream);
  });
}

/**
 * Smart upload — accepts either a multer file object (buffer or path)
 * or a raw buffer/path string directly.
 */
async function uploadImage(fileOrPath, options = {}) {
  try {
    // multer memoryStorage → req.file has .buffer
    if (fileOrPath && typeof fileOrPath === "object" && fileOrPath.buffer) {
      return await uploadFromBuffer(fileOrPath.buffer, options);
    }
    // raw Buffer
    if (Buffer.isBuffer(fileOrPath)) {
      return await uploadFromBuffer(fileOrPath, options);
    }
    // file path string (local dev disk storage fallback)
    if (typeof fileOrPath === "string") {
      return await uploadFromPath(fileOrPath, options);
    }
    throw new Error("Invalid file input — expected Buffer or file path string");
  } catch (error) {
    logger.error("Cloudinary upload error:", error.message || error);
    throw error;
  }
}

async function deleteImage(publicId) {
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (error) {
    logger.error("Cloudinary delete error:", error.message || error);
  }
}

function buildOptions(options) {
  const { transformation, folder, ...rest } = options;
  return {
    folder:          folder || "cafe-system",
    use_filename:    true,
    unique_filename: true,
    overwrite:       false,
    transformation:  transformation || [
      { width: 1000, height: 800, crop: "limit", quality: "auto:good", fetch_format: "auto" },
    ],
    ...rest,
  };
}

module.exports = { cloudinary, uploadImage, deleteImage, uploadFromBuffer, uploadFromPath };
