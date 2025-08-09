import mongoose from 'mongoose';

const chatSchema = new mongoose.Schema({
  wa_id: { type: String, required: true, unique: true },
  contactName: { type: String, default: 'Unknown' },
  latestMessage: { type: String, default: '' },
  timestamp: { type: Date, default: Date.now },
  unreadCount: { type: Number, default: 0 },
});

const Chat = mongoose.model('Chat', chatSchema);
export default Chat;
