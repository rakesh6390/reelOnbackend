const mongoose = require("mongoose");

const User = require("./models/User");
const Conversation = require("./models/Conversation");
const Message = require("./models/Message");
const { verifyAccessToken } = require("./utils/jwt");
const { sanitizeMessageContent } = require("./controllers/message.controller");

function parseCookieHeader(cookieHeader = "") {
  return cookieHeader
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .reduce((acc, part) => {
      const idx = part.indexOf("=");
      if (idx === -1) return acc;
      const k = decodeURIComponent(part.slice(0, idx).trim());
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      acc[k] = v;
      return acc;
    }, {});
}

function extractTokenFromSocket(socket) {
  const authToken = socket.handshake?.auth?.token;
  if (authToken) return String(authToken);

  const headerAuth = socket.handshake?.headers?.authorization || "";
  if (headerAuth.startsWith("Bearer ")) return headerAuth.slice("Bearer ".length).trim();

  const cookieName = process.env.COOKIE_NAME || "access_token";
  const cookies = parseCookieHeader(socket.handshake?.headers?.cookie || "");
  if (cookies[cookieName]) return cookies[cookieName];

  return null;
}

async function broadcastPresence(io, userId, { isOnline, lastSeen }) {
  const convos = await Conversation.find({ participants: userId }).lean();
  const others = new Set();
  for (const c of convos) {
    for (const p of c.participants || []) {
      const pid = String(p);
      if (pid !== String(userId)) others.add(pid);
    }
  }
  for (const otherId of others) {
    io.to(otherId).emit("presence-update", { userId: String(userId), isOnline, lastSeen: lastSeen || null });
  }
}

function registerSocketHandlers(io) {
  io.use((socket, next) => {
    try {
      const token = extractTokenFromSocket(socket);
      if (!token) return next(new Error("Unauthorized"));
      const decoded = verifyAccessToken(token, { secret: process.env.JWT_SECRET });
      socket.data.userId = String(decoded.sub);
      return next();
    } catch {
      return next(new Error("Unauthorized"));
    }
  });

  io.on("connection", async (socket) => {
    const userId = socket.data.userId;

    socket.join(userId);

    await User.updateOne({ _id: userId }, { $set: { isOnline: true } }).catch(() => {});
    await broadcastPresence(io, userId, { isOnline: true, lastSeen: null }).catch(() => {});

    socket.on("send-message", async (payload, ack) => {
      try {
        const receiverId = String(payload?.receiverId || "");
        const cleaned = sanitizeMessageContent(payload?.content);
        if (!mongoose.isValidObjectId(receiverId) || !cleaned) {
          if (typeof ack === "function") ack({ ok: false, message: "Invalid payload" });
          return;
        }

        // Ensure receiver exists
        const receiverExists = await User.exists({ _id: receiverId });
        if (!receiverExists) {
          if (typeof ack === "function") ack({ ok: false, message: "Receiver not found" });
          return;
        }

        const participants = [String(userId), receiverId];
        let convo = await Conversation.findOne({ participants: { $all: participants, $size: 2 } });
        if (!convo) convo = await Conversation.create({ participants, updatedAt: new Date() });

        const msg = await Message.create({
          conversationId: convo._id,
          sender: userId,
          receiver: receiverId,
          content: cleaned,
          read: false,
          createdAt: new Date()
        });

        convo.lastMessage = msg._id;
        convo.updatedAt = new Date();
        await convo.save();

        const message = msg.toObject();

        io.to(receiverId).emit("receive-message", message);
        io.to(userId).emit("receive-message", message);

        if (typeof ack === "function") ack({ ok: true, message });
      } catch (e) {
        if (typeof ack === "function") ack({ ok: false, message: "Failed to send" });
      }
    });

    socket.on("typing", async (payload) => {
      const receiverId = String(payload?.receiverId || "");
      const isTyping = Boolean(payload?.isTyping);
      if (!mongoose.isValidObjectId(receiverId)) return;
      io.to(receiverId).emit("typing", { from: userId, isTyping });
    });

    socket.on("mark-as-read", async (payload, ack) => {
      try {
        const conversationId = String(payload?.conversationId || "");
        if (!mongoose.isValidObjectId(conversationId)) {
          if (typeof ack === "function") ack({ ok: false, message: "Invalid conversationId" });
          return;
        }

        const convo = await Conversation.findById(conversationId).lean();
        if (!convo) {
          if (typeof ack === "function") ack({ ok: false, message: "Conversation not found" });
          return;
        }
        const isParticipant = (convo.participants || []).map(String).includes(String(userId));
        if (!isParticipant) {
          if (typeof ack === "function") ack({ ok: false, message: "Forbidden" });
          return;
        }

        await Message.updateMany(
          { conversationId, receiver: userId, read: false },
          { $set: { read: true } }
        );

        const otherId = (convo.participants || []).map(String).find((p) => p !== String(userId));
        if (otherId) io.to(otherId).emit("message-read", { conversationId, readerId: userId });
        if (typeof ack === "function") ack({ ok: true });
      } catch {
        if (typeof ack === "function") ack({ ok: false, message: "Failed" });
      }
    });

    socket.on("disconnect", async () => {
      const lastSeen = new Date();
      await User.updateOne({ _id: userId }, { $set: { isOnline: false, lastSeen } }).catch(() => {});
      await broadcastPresence(io, userId, { isOnline: false, lastSeen }).catch(() => {});
    });
  });
}

module.exports = { registerSocketHandlers };

