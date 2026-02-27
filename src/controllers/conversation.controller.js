const mongoose = require("mongoose");

const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const { httpError } = require("../utils/httpError");

async function listConversations(req, res, next) {
  try {
    const userId = String(req.user.id);
    const conversations = await Conversation.find({ participants: userId })
      .populate({
        path: "participants",
        select: "name email avatar about isOnline lastSeen createdAt"
      })
      .populate("lastMessage")
      .sort({ updatedAt: -1 })
      .lean();

    // Attach unread count and the "other" participant for UI
    const enriched = await Promise.all(
      conversations.map(async (c) => {
        const otherUser =
          (c.participants || []).find((p) => String(p?._id || p) !== userId) || null;
        const otherId = otherUser ? String(otherUser._id || otherUser) : null;
        const unreadCount = await Message.countDocuments({
          conversationId: c._id,
          receiver: userId,
          read: false
        });
        return {
          _id: c._id,
          participants: c.participants,
          otherId,
          otherUser,
          lastMessage: c.lastMessage || null,
          updatedAt: c.updatedAt,
          unreadCount
        };
      })
    );

    return res.json({ conversations: enriched });
  } catch (err) {
    return next(err);
  }
}

async function getOrCreateConversation(req, res, next) {
  try {
    const { otherUserId } = req.params;
    if (!mongoose.isValidObjectId(otherUserId)) throw httpError(400, "Invalid otherUserId");

    const userId = String(req.user.id);
    const participants = [userId, String(otherUserId)];

    let convo = await Conversation.findOne({ participants: { $all: participants, $size: 2 } }).lean();
    if (!convo) {
      convo = await Conversation.create({ participants, updatedAt: new Date() });
      convo = convo.toObject();
    }

    return res.json({ conversation: convo });
  } catch (err) {
    return next(err);
  }
}

module.exports = { listConversations, getOrCreateConversation };

