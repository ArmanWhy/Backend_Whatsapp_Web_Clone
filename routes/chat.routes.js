// routes/chat.routes.js
import express from "express";
import {
  getAllChats,
  getChatMessages,
  handleIncomingMessage,
  markChatAsRead
} from "../controllers/chat.controller.js";

const router = express.Router();

// ✅ Fetch all chats (chat list)
router.get("/", getAllChats);

// ✅ Fetch all messages of a specific chat
router.get("/:wa_id/messages", getChatMessages);

// ✅ Incoming message webhook or API
router.post("/message", handleIncomingMessage);

// ✅ Mark chat as read
router.patch("/:wa_id/read", markChatAsRead);


export default router;
