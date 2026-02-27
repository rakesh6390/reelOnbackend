const mongoose = require("mongoose");
const sanitizeHtml = require("sanitize-html");

const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const { httpError } = require("../utils/httpError");

function sanitizeMessageContent(content) {
  return sanitizeHtml(String(content || ""), { allowedTags: [], allowedAttributes: {} }).trim();
}

async function getMessages(req, res, next) {
  try {
    const { conversationId } = req.params;
    if (!mongoose.isValidObjectId(conversationId)) throw httpError(400, "Invalid conversationId");

    const convo = await Conversation.findById(conversationId).lean();
    if (!convo) throw httpError(404, "Conversation not found");
    const isParticipant = convo.participants.map(String).includes(String(req.user.id));
    if (!isParticipant) throw httpError(403, "Forbidden");

    const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 50);
    const page = Math.max(Number(req.query.page || 1), 1);
    const skip = (page - 1) * limit;

    // Fetch newest first for paging, then return chronological order.
    const items = await Message.find({ conversationId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    items.reverse();

    return res.json({
      messages: items,
      page,
      limit,
      hasMore: items.length === limit
    });
  } catch (err) {
    return next(err);
  }
}

async function sendMessageHttp(req, res, next) {
  try {
    const { receiverId, content } = req.body || {};
    if (!mongoose.isValidObjectId(receiverId)) throw httpError(400, "Invalid receiverId");

    const cleaned = sanitizeMessageContent(content);
    if (!cleaned) throw httpError(400, "content is required");

    const senderId = String(req.user.id);
    const participants = [senderId, String(receiverId)];

    let convo = await Conversation.findOne({
      participants: { $all: participants, $size: 2 }
    });

    if (!convo) {
      convo = await Conversation.create({ participants, updatedAt: new Date() });
    }

    const message = await Message.create({
      conversationId: convo._id,
      sender: senderId,
      receiver: receiverId,
      content: cleaned,
      read: false,
      createdAt: new Date()
    });

    convo.lastMessage = message._id;
    convo.updatedAt = new Date();
    await convo.save();

    return res.status(201).json({ message });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getMessages, sendMessageHttp, sanitizeMessageContent };

