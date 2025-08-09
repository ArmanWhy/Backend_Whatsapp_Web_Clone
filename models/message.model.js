import mongoose from "mongoose";

const messageSchema = new mongoose.Schema({
    message_id: {
        type: String,
        unique: true,
    },
    wa_id: String,
    name: String,
    message: String,
    type: {
        type: String,
        enum: ['text', 'image', 'video', 'other'],
        default: 'text',
    },
    timestamp: {
        type: Date,
        default: Date.now,
    },
    status: {
        type: String,
        enum: ['sent', 'delivered', 'read'],
        default: 'sent',
    },
    read: {
        type: Boolean,
        default: false,
    }
}, { timestamps: true, collection: 'processed_messages' })


const Message = mongoose.model('Message', messageSchema);
export default Message;