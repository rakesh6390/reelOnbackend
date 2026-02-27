const User = require("../models/User");
const sanitizeHtml = require("sanitize-html");
const { httpError } = require("../utils/httpError");
const { destroyByPublicId, uploadAvatarBuffer } = require("../utils/cloudinary");

function safeUser(u) {
  return {
    _id: u._id,
    name: u.name,
    email: u.email,
    avatar: u.avatar,
    about: u.about,
    isOnline: u.isOnline,
    lastSeen: u.lastSeen,
    createdAt: u.createdAt
  };
}

async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user.id);
    if (!user) throw httpError(404, "User not found");
    return res.json({ user: safeUser(user) });
  } catch (err) {
    return next(err);
  }
}

async function updateMe(req, res, next) {
  try {
    const body = req.body || {};

    const update = {};

    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      const name = String(body.name || "").trim();
      if (name.length < 2 || name.length > 50) throw httpError(400, "Display name must be 2-50 characters");
      update.name = name;
    }

    if (Object.prototype.hasOwnProperty.call(body, "about")) {
      const raw = String(body.about || "");
      const about = sanitizeHtml(raw, { allowedTags: [], allowedAttributes: {} }).trim();
      if (about.length > 160) throw httpError(400, "About must be 0-160 characters");
      update.about = about;
    }

    if (!Object.keys(update).length) throw httpError(400, "Nothing to update");

    const user = await User.findByIdAndUpdate(req.user.id, update, { new: true, runValidators: true });
    if (!user) throw httpError(404, "User not found");

    return res.json({ user: safeUser(user) });
  } catch (err) {
    return next(err);
  }
}

async function updateMyAvatar(req, res, next) {
  try {
    if (!req.file) throw httpError(400, "avatar file is required");

    const user = await User.findById(req.user.id);
    if (!user) throw httpError(404, "User not found");

    const prevPublicId = String(user.avatarPublicId || "");

    const uploaded = await uploadAvatarBuffer(req.file.buffer, {
      mimetype: req.file.mimetype,
      userId: String(user._id)
    });

    user.avatar = uploaded.secure_url || uploaded.url || "";
    user.avatarPublicId = uploaded.public_id || "";
    await user.save();

    if (prevPublicId && prevPublicId !== user.avatarPublicId) {
      destroyByPublicId(prevPublicId);
    }

    return res.json({ user: safeUser(user) });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const search = String(req.query.search || "").trim();
    const filter = { _id: { $ne: req.user.id } };
    if (search) {
      filter.name = { $regex: search, $options: "i" };
    }

    const users = await User.find(filter).sort({ name: 1 }).limit(50);
    return res.json({ users: users.map(safeUser) });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listUsers, getMe, updateMe, updateMyAvatar };

