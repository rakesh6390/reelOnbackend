const router = require("express").Router();
const { requireAuth } = require("../middleware/auth");
const { listConversations, getOrCreateConversation } = require("../controllers/conversation.controller");

router.get("/", requireAuth, listConversations);
router.get("/with/:otherUserId", requireAuth, getOrCreateConversation);

module.exports = router;

