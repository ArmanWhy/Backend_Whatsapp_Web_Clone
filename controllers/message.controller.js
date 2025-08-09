import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid'; //to generate a mock message ID

import Message from '../models/message.model.js';

const __dirname = path.resolve()   // because ES6 doesn't have __dirname by default

export const processPayloads = async (req, res) => {
    try {
        const payloadDir = path.join(__dirname, 'payloads');
        const fileNames = fs.readdirSync(payloadDir);

        for (const fileName of fileNames) {
            const filePath = path.join(payloadDir, fileName);
            const rawData = fs.readFileSync(filePath, 'utf8');
            const payload = JSON.parse(rawData);

            const entries = payload?.metaData?.entry || [];

            for (const entry of entries) {
                const changes = entry?.changes || [];

                for (const change of changes) {
                    const value = change?.value;

                    // Handle messages
                    if (value?.messages) {
                        const messages = value.messages;
                        const contacts = value.contacts || [];

                        for (let i = 0; i < messages.length; i++) {
                            const msg = messages[i];
                            const contact = contacts[i] || {};

                            const wa_id = contact.wa_id || msg.from;
                            const name = contact.profile?.name || "Unknown";
                            const message_id = msg.id || msg.meta_msg_id || 'no-id';

                            await Message.findOneAndUpdate(
                                { message_id },
                                {
                                    message_id,
                                    wa_id,
                                    name,
                                    message: msg.text?.body || '[non-text]',
                                    type: msg.type || 'text',
                                    timestamp: new Date(Number(msg.timestamp) * 1000),
                                    status: 'sent',
                                },
                                { upsert: true, new: true }
                            );
                        }
                    }

                    // Handle statuses
                    if (value?.statuses) {
                        for (const status of value.statuses) {
                            const message_id = status.id || status.meta_msg_id;
                            const statusValue = status.status; // sent, delivered, read

                            if (message_id) {
                                await Message.findOneAndUpdate(
                                    { message_id },
                                    { status: statusValue },
                                    { new: true }
                                );
                            }
                        }
                    }
                }
            }
        }

        res.status(200).json({ message: '✅ All payloads processed successfully' });
    } catch (err) {
        console.error('❌ Error processing payloads:', err.message);
        res.status(500).json({ error: 'Failed to process payloads', details: err.message });
    }
};


export const getChats = async (req, res) => {
  try {
    const chats = await Message.aggregate([
      {
        $match: {
          message: { $exists: true, $ne: null }  // 💡 Only include messages that have text
        }
      },
      {
        $sort: { timestamp: -1 }
      },
      {
        $group: {
          _id: "$wa_id",
          name: { 
            $first: {
              $cond: [
                { $in:["$name", ["You", "Unknown"]]},
                null,
                "$name"
              ]
            }
           },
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

    // Fetch unread count for each wa_id
    for (const chat of chats) {
      if(!chat.name){
        const lastReal = await Message.findOne({
          wa_id: chat.wa_id,
          name: { $nin: ["You", "Unknown"]}
        }).sort({ timestamp: -1});
        chat.name = lastReal?.name || "Unknown"
      }
    }

    res.status(200).json({ message: "Chats fetched successfully", chats });
  } catch (error) {
    console.error("❌ Error in getChats:", error);
    res.status(500).json({ error: "Failed to fetch chats", details: error.message });
  }
};

export const getMessagesByWaId = async (req, res) => {
    const { wa_id } = req.params;

    try {
        const messages = await Message.find({ wa_id }).sort({ timestamp: 1 });

        res.status(200).json({
            message: `Messages fetched for wa_id: ${wa_id}`,
            messages
        })
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch messages', details: error.message });
    }
}

export const sendMessage = async (req, res) => {
    try {
        const { wa_id, name, message } = req.body;

        if( !wa_id || !message) {
            return res.status(400).json({ error: 'wa_id and message are required.' });
        }


        let contactName = name;
        if(!contactName){
          const existingMsg = await Message.findOne({ wa_id }).sort({ timestamp: -1 })
          if (existingMsg && existingMsg.name && existingMsg.name !== 'You' && existingMsg.name !== 'Unknown') {
            contactName = existingMsg.name;
          }
        }

        const newMessage = await Message.create({
            message_id: uuidv4(),   // unique ID for mock message
            wa_id,
            name: contactName || 'Unknown',
            message,
            type: 'text',
            timestamp: new Date(),
            status: 'sent'
        });

        // Emit live update so frontend instantly sees the message
        if(req.io) {
          req.io.emit('new_message', {
            wa_id,
            latestMessage: message,
            timestamp: newMessage.timestamp
          })
        }

        res.status(200).json({ message: 'Message sent successfully (simulated)', data: newMessage });
    } catch (error) {
        console.error("❌ Error sending message:", error.message);
        res.status(500).json({ error: 'Failed to send message', details: error.message });
    }
}

export const markMessagesAsRead = async (req, res) => {
  const { wa_id } = req.params;

  if (!wa_id) {
    return res.status(400).json({ error: 'wa_id is required' });
  }

  try {
    await Message.updateMany(
      { wa_id, read: false },
      { $set: { read: true, status: 'read' } }
    );

    res.status(200).json({ message: `Messages for ${wa_id} marked as read.` });
  } catch (error) {
    console.error("❌ Error marking messages as read:", error.message);
    res.status(500).json({ error: 'Failed to update read status', details: error.message });
  }
};
