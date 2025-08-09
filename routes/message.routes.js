import express from 'express';
import {
  processPayloads,
  getChats,
  getMessagesByWaId,
  sendMessage,
  markMessagesAsRead
} from '../controllers/message.controller.js';

import  mapWebhookToChat  from '../utils/webhookMapper.js';
import Message from '../models/message.model.js';
import Chat from '../models/chat.model.js';

const router = express.Router();


// POST /api/messages/process. Process sample payload files from /payloads folder

router.post('/process', processPayloads);

// POST /api/messages/webhook
router.post('/webhook', async (req, res) => {
  try {
    const payload = req.body;
    const mappedChat = mapWebhookToChat(payload);

    if(!mappedChat || !mappedChat.wa_id) {
      return res.status(200).json({ error: 'Invalid payload: no wa_id found' });
    }

    //Save chat (upsert for existing contact)
      await Chat.findOneAndUpdate(
        { wa_id: mappedChat.wa_id },
        {
          wa_id: mappedChat.wa_id,
          contactName: mappedChat.contactName || "Unknown",
          latestMessage: mappedChat.latestMessage,
          timestamp: mappedChat.timestamp,
          $inc: mappedChat.messages[0].from === mappedChat.wa_id ? { unreadCout: 1 } : {}
        },
        { upsert: true, new: true }
      );

      //save message
      const msgData = mappedChat.messages[0];
      await Message.create({
        wa_id: mappedChat.wa_id,
        from: msgData.from,
        type: msgData.type,
        message: msgData.body,
        timestamp: msgData.timestamp,
        status: msgData.status
      })

      const updatedChat = await Chat.findOneAndDelete({ wa_id: mappedChat.wa_id });
      //Emit live update via Socket.IO
      req.io.emit('new_message', {
        wa_id: mappedChat.wa_id,
        contactName: mappedChat.contactName || "Unknown",
        latestMessage: mappedChat.latestMessage,
        timestamp: mappedChat.timestamp,
        unreadCout: updatedChat?.unreadCount || 0 
      });

      console.log('Mapped Chat Saved & Emitted: ', mappedChat)

      res.sendStatus(200)


  } catch (error) {
    console.log('Error processin webhook: ',error)
    res.status(500).json({ error: 'Failed to process webhook', details: error.message });
  }
})

// GET /api/messages/chats. Get recent chat list with latest message & unread count

router.get('/chats', getChats);


// GET /api/messages/:wa_id. Get all messages with a specific user

router.get('/:wa_id', getMessagesByWaId);


// POST /api/messages/send. Simulate sending a new message
router.post('/send', sendMessage);


//  * PUT /api/messages/read/:wa_id.  Mark all messages with user as read

router.put('/read/:wa_id', markMessagesAsRead);

export default router;
