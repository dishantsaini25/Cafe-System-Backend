"use strict";

const multer = require("multer");
const path = require("path");
const { AppError } = require("../utils/errors");

// ── Memory storage — no temp disk writes needed on deployed servers ──────────
// Files land in req.file.buffer; cloudinary.js uploads from buffer via stream.
const storage = multer.memoryStorage();

// File filter: images only
const imageFilter = (req, file, cb) => {
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new AppError("Only JPEG, PNG and WebP images are allowed", 400, "INVALID_FILE_TYPE"), false);
  }
};

const uploadImage = multer({
  storage,
  fileFilter: imageFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

module.exports = { uploadImage };
