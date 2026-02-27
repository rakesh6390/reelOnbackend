const multer = require("multer");
const { httpError } = require("../utils/httpError");

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!allowed.includes(file.mimetype)) {
    return cb(httpError(400, "Only jpg, png, webp, gif images are allowed"));
  }
  return cb(null, true);
}

const uploadAvatar = multer({
  storage,
  fileFilter,
  limits: { fileSize: 4 * 1024 * 1024 }
});

module.exports = { uploadAvatar };

