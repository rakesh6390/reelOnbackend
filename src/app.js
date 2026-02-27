const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const messageRoutes = require("./routes/message.routes");
const conversationRoutes = require("./routes/conversation.routes");

function stripMongoOperators(value) {
  if (Array.isArray(value)) {
    return value.map(stripMongoOperators);
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const clean = {};
  for (const [key, val] of Object.entries(value)) {
    if (key.startsWith("$") || key.includes(".")) continue;
    clean[key] = stripMongoOperators(val);
  }
  return clean;
}

function sanitizeRequest(req, _res, next) {
  if (req.body && typeof req.body === "object") {
    req.body = stripMongoOperators(req.body);
  }
  if (req.params && typeof req.params === "object") {
    req.params = stripMongoOperators(req.params);
  }
  if (req.query && typeof req.query === "object") {
    req.query = stripMongoOperators(req.query);
  }
  next();
}

function createApp() {
  const app = express();

  app.set("trust proxy", 1);

  const allowedOrigin =
    process.env.CLIENT_ORIGIN || "http://localhost:5173";

  // ✅ CORS FIRST
  app.use(
    cors({
      origin: allowedOrigin,
      credentials: true,
    })
  );

  // ✅ Handle preflight
  app.options(/.*/, cors({
    origin: allowedOrigin,
    credentials: true,
  }));

  app.use(helmet());

  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      limit: 200,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    })
  );

  app.use(sanitizeRequest);
  app.use(express.json({ limit: "200kb" }));
  app.use(cookieParser());

  app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/messages", messageRoutes);
  app.use("/api/conversations", conversationRoutes);

  app.use((err, _req, res, _next) => {
    const status = err.statusCode || 500;
    const message =
      status >= 500 ? "Internal server error" : err.message;

    res.status(status).json({ message });
  });

  return app;
}

module.exports = { createApp };
