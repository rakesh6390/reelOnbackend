const bcrypt = require("bcrypt");
const validator = require("validator");

const User = require("../models/User");
const { signAccessToken } = require("../utils/jwt");
const { httpError } = require("../utils/httpError");

function buildCookieOptions() {
  const secure = String(process.env.COOKIE_SECURE || "false") === "true";
  return {
    httpOnly: true,
    secure,
    sameSite: secure ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000
  };
}

function shouldUseCookie() {
  return String(process.env.AUTH_USE_COOKIE || "false") === "true";
}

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

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password) throw httpError(400, "name, email, password are required");
    if (!validator.isEmail(String(email))) throw httpError(400, "Invalid email");
    if (String(password).length < 6) throw httpError(400, "Password must be at least 6 characters");

    const existing = await User.findOne({ email: String(email).toLowerCase() }).lean();
    if (existing) throw httpError(409, "Email already in use");

    const hashed = await bcrypt.hash(String(password), 12);
    const user = await User.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      password: hashed,
      createdAt: new Date()
    });

    const token = signAccessToken(
      { sub: String(user._id) },
      { secret: process.env.JWT_SECRET, expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    if (shouldUseCookie()) {
      res.cookie(process.env.COOKIE_NAME || "access_token", token, buildCookieOptions());
    }

    return res.status(201).json({ user: safeUser(user), token: shouldUseCookie() ? undefined : token });
  } catch (err) {
    console.error("REGISTER ERROR:");
    console.error(err);
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) throw httpError(400, "email, password are required");
    if (!validator.isEmail(String(email))) throw httpError(400, "Invalid email");

    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select("+password");
    if (!user) throw httpError(401, "Invalid credentials");

    const ok = await bcrypt.compare(String(password), user.password);
    if (!ok) throw httpError(401, "Invalid credentials");

    const token = signAccessToken(
      { sub: String(user._id) },
      { secret: process.env.JWT_SECRET, expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    if (shouldUseCookie()) {
      res.cookie(process.env.COOKIE_NAME || "access_token", token, buildCookieOptions());
    }

    user.password = undefined;
    return res.json({ user: safeUser(user), token: shouldUseCookie() ? undefined : token });
  } catch (err) {
    return next(err);
  }
}

module.exports = { register, login, shouldUseCookie };

