const router = require("express").Router();
const { requireAuth } = require("../middleware/auth");
const { getMessages, sendMessageHttp } = require("../controllers/message.controller");

router.get("/:conversationId", requireAuth, getMessages);
router.post("/", requireAuth, sendMessageHttp);

module.exports = router;

