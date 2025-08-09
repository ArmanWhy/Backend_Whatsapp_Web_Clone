import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';
import connectDB from './config/db.js';
import chatRoutes from './routes/chat.routes.js';
import Message from './models/message.model.js';
import Chat from './models/chat.model.js';
import messageRoutes from './routes/message.routes.js';

dotenv.config();
connectDB();

const app = express();
const server = http.createServer(app);

// Socket.IO setup
const io = new Server(server, {
  cors: {
    origin: '*', // Change to your frontend origin in production
    methods: ['GET', 'POST', 'PATCH']
  }
});

// Middleware
app.use(cors());

app.use((req, res, next) => {
  if (req.method === "GET") {
    return next();
  }
  express.json()(req, res, next);
});


// Pass io to routes (so controllers can emit events)
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Routes
app.use('/api/chats', chatRoutes);
app.use('/api/messages', messageRoutes);

// Default route
app.get('/', (req, res) => {
  res.send('✅ WhatsApp Web Clone Backend Running');
});

// Socket.IO connection
io.on('connection', (socket) => {
  console.log(`🟢 Client connected: ${socket.id}`);

  socket.on('join_chat', (wa_id) => {
    socket.join(wa_id);
    console.log(`Socket ${socket.id} joined room: ${wa_id}`);
  });

  socket.on('send_message', async (data) => {
    const { wa_id, message, name } = data;
    if (!wa_id || !message) {
      return; // invalid data, ignore
    }

    // Save message in DB 
    try {
      const newMessage = await Message.create({
        wa_id,
        name: name || 'Unknown',
        message,
        type: 'text',
        timestamp: new Date(),
        status: 'sent',
        read: false
      });

      console.log(`Message saved, emitting to room ${wa_id}`);

      await Chat.findByIdAndUpdate(
        { wa_id },
        {
          wa_id,
          contactName: name || 'Unknown',
          latestMessage: message,
          timestamp: newMessage.timestamp,
          $inc: { unreadCount: 1 }
        },
        { upsert: true, new: true }
      )

      // Emit to everyone in the chat room
      io.to(wa_id).emit('receive_message', newMessage);
    } catch (error) {
      console.error('Error saving message:', error);
    }
  });

  socket.on('disconnect', () => {
    console.log(`🔴 Client disconnected: ${socket.id}`);
  });
});


// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
