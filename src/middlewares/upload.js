"use strict";

const multer = require("multer");
const { AppError } = require("../utils/errors");

// ── Memory storage — works on ALL platforms including Vercel/Railway/Render ──
// File goes into req.file.buffer (no disk write needed)
const storage = multer.memoryStorage();

// File filter: images only
const imageFilter = (req, file, cb) => {
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new AppError("Only JPEG, PNG and WebP images are allowed", 400, "INVALID_FILE_TYPE"),
      false
    );
  }
};

const uploadImage = multer({
  storage,
  fileFilter: imageFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

module.exports = { uploadImage };
