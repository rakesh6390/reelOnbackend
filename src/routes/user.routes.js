const router = require("express").Router();
const { requireAuth } = require("../middleware/auth");
const { listUsers, getMe, updateMe, updateMyAvatar } = require("../controllers/user.controller");
const { uploadAvatar } = require("../middleware/avatarUpload");
const { httpError } = require("../utils/httpError");

router.get("/me", requireAuth, getMe);
router.patch("/me", requireAuth, updateMe);
router.post("/me/avatar", requireAuth, (req, res, next) => {
  uploadAvatar.single("avatar")(req, res, (err) => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") return next(httpError(400, "Avatar must be <= 4MB"));
    return next(httpError(err.statusCode || 400, err.message || "Invalid avatar upload"));
  });
}, updateMyAvatar);
router.get("/", requireAuth, listUsers);

module.exports = router;

