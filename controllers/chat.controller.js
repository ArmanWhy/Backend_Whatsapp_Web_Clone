import { v4 as uuidv4 } from "uuid";
import Message from "../models/message.model.js";
import Chat from "../models/chat.model.js";

// Get all chats from Chat collection, sorted by latest timestamp
export const getAllChats = async (req, res) => {
  try {
    // Use aggregation on Message model to get latest chat info
    const chats = await Message.aggregate([
      {
        $match: {
          message: { $exists: true, $ne: null }
        }
      },
      {
        $sort: { timestamp: -1 }
      },
      {
        $group: {
          _id: "$wa_id",
          name: { $first: "$name" },
          latestMessage: { $first: "$message" },
          timestamp: { $first: "$timestamp" }
        }
      },
      {
        $project: {
          _id: 0,
          wa_id: "$_id",
          name: 1,
          latestMessage: 1,
          timestamp: 1
        }
      },
    ]);

    for (const chat of chats) {
      const chatDoc = await Chat.findOne({ wa_id: chat.wa_id }).lean();
      if (chatDoc?.contactName) {
        chat.name = chatDoc.contactName;
      }
      const unreadCount = await Message.countDocuments({
        wa_id: chat.wa_id,
        read: false
      });
      chat.unreadCount = unreadCount;
    }

    res.status(200).json({ chats });
  } catch (error) {
    console.error("Error in getAllChats:", error);
    res.status(500).json({ error: "Server error while fetching chats" });
  }
};

// Get all messages for a specific chat (same as before)
export const getChatMessages = async (req, res) => {
  try {
    const { wa_id } = req.params;
    const messages = await Message.find({ wa_id }).sort({ timestamp: 1 });

    const formattedMessages = messages.map(msg => ({
      message: msg.message,
      name: msg.name,
      timestamp: msg.timestamp,
      status: msg.status,
      type: msg.type,
    }));

    res.status(200).json({ messages: formattedMessages });
  } catch (error) {
    console.error("Error fetching messages:", error);
    res.status(500).json({ error: "Failed to fetch messages" });
  }
};

// Handle incoming message, save message and update chat info
export const handleIncomingMessage = async (req, res) => {
  try {
    const { wa_id, text, sender } = req.body;
    console.log("Incoming message payload:", req.body);

    if (!wa_id || !text) {
      return res.status(400).json({ error: "Missing wa_id or text" });
    }

    // Save new message
    const message = new Message({
      wa_id,
      message: text,
      name: sender || "Unknown",
      type: "text",
      timestamp: new Date(),
      status: "sent",
      read: false,
      message_id: uuidv4(),
    });
    await message.save();

    // Update or create chat document with latest message info
    await Chat.findOneAndUpdate(
      { wa_id },
      {
        wa_id,
        contactName: sender || "Unknown",
        latestMessage: text,
        timestamp: message.timestamp,
        $inc: { unreadCount: 1 }
      },
      { upsert: true, new: true }
    );

    res.status(201).json({ success: true, message: "Message stored and chat updated" });
  } catch (error) {
    console.error("Error handling incoming message:", error);
    res.status(500).json({ error: "Failed to handle incoming message" });
  }
};

// Mark chat as read (update read status in messages and reset unreadCount in Chat)
export const markChatAsRead = async (req, res) => {
  try {
    const { wa_id } = req.params;
    await Message.updateMany({ wa_id }, { $set: { read: true, status: 'read' } });

    await Chat.findOneAndUpdate({ wa_id }, { $set: { unreadCount: 0 } });

    res.status(200).json({ success: true, message: "Chat marked as read" });
  } catch (error) {
    console.error("Error marking chat as read:", error);
    res.status(500).json({ error: "Failed to mark chat as read" });
  }
};
