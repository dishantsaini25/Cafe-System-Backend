"use strict";

const cloudinary = require("cloudinary").v2;
const { Readable } = require("stream");
const logger = require("./logger");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure:     true,
});

// ── Validate Cloudinary config at startup ─────────────────────────────────────
// Render env vars must be set correctly — log a clear warning if missing/wrong
const _cn = process.env.CLOUDINARY_CLOUD_NAME;
const _ak = process.env.CLOUDINARY_API_KEY;
const _as = process.env.CLOUDINARY_API_SECRET;

if (!_cn || !_ak || !_as) {
  logger.error(
    "Cloudinary env vars missing! Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET in Render environment."
  );
} else if (_cn.toLowerCase() === "cafe") {
  logger.error(
    `CLOUDINARY_CLOUD_NAME is set to "${_cn}" which looks wrong. ` +
    `Go to Cloudinary Dashboard → top-left cloud name → copy the exact value and update CLOUDINARY_CLOUD_NAME in Render env.`
  );
} else {
  logger.info(`Cloudinary configured: cloud="${_cn}"`);
}

/**
 * Upload to Cloudinary.
 * Accepts either:
 *   • a file path string  (legacy / local dev)
 *   • a Buffer            (production — multer memoryStorage)
 */
async function uploadImage(filePathOrBuffer, options = {}) {
  try {
    const uploadOptions = {
      folder:            options.folder || "cafe-system",
      use_filename:      true,
      unique_filename:   true,
      overwrite:         false,
      resource_type:     "image",
      transformation: options.transformation || [
        { width: 800, height: 600, crop: "limit", quality: "auto:good" },
      ],
      ...options,
    };

    let result;

    if (Buffer.isBuffer(filePathOrBuffer)) {
      // ── Upload from memory buffer via upload_stream ──────────────────────
      result = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          uploadOptions,
          (error, res) => {
            if (error) reject(error);
            else resolve(res);
          }
        );
        Readable.from(filePathOrBuffer).pipe(stream);
      });
    } else {
      // ── Upload from file path (local dev) ────────────────────────────────
      result = await cloudinary.uploader.upload(filePathOrBuffer, uploadOptions);
    }

    return { url: result.secure_url, publicId: result.public_id };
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

module.exports = { cloudinary, uploadImage, deleteImage };
