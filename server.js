const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Store active rooms
const rooms = {};

// Root route for server health check
app.get('/', (req, res) => {
  res.send('WebRTC Signaling Server is running');
});

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);
  
  // Handle room joining
  socket.on('join-room', (roomId) => {
    console.log(`User ${socket.id} joining room: ${roomId}`);
    
    // Leave previous rooms
    if (socket.roomId) {
      socket.leave(socket.roomId);
      
      // Remove user from previous room
      if (rooms[socket.roomId]) {
        rooms[socket.roomId] = rooms[socket.roomId].filter(id => id !== socket.id);
        
        // Notify others in the room
        socket.to(socket.roomId).emit('user-disconnected', socket.id);
      }
    }
    
    // Join new room
    socket.join(roomId);
    socket.roomId = roomId;
    
    // Initialize room if it doesn't exist
    if (!rooms[roomId]) {
      rooms[roomId] = [];
    }
    
    // Add user to room
    rooms[roomId].push(socket.id);
    
    // Notify others in the room
    socket.to(roomId).emit('user-connected', socket.id);
    
    // Log active users in the room
    console.log(`Active users in room ${roomId}:`, rooms[roomId]);
    
    // Notify the joining user about existing peers
    const peersInRoom = rooms[roomId].filter(id => id !== socket.id);
    if (peersInRoom.length > 0) {
      socket.emit('existing-users', peersInRoom);
      console.log(`Notified ${socket.id} about existing users:`, peersInRoom);
    }
  });
  
  // Handle WebRTC signaling
  socket.on('offer', (data) => {
    console.log(`Received offer from ${socket.id} in room ${data.roomId}`);
    socket.to(data.roomId).emit('offer', data.offer);
  });
  
  socket.on('answer', (data) => {
    console.log(`Received answer from ${socket.id} in room ${data.roomId}`);
    socket.to(data.roomId).emit('answer', data.answer);
  });
  
  socket.on('ice-candidate', (data) => {
    console.log(`Received ICE candidate from ${socket.id} in room ${data.roomId}`);
    socket.to(data.roomId).emit('ice-candidate', data.candidate);
  });
  
  // Handle YouTube synchronization events
  socket.on('youtube-event', (data) => {
    console.log(`Received YouTube event: ${data.type} from ${socket.id} in room ${data.roomId}`);
    socket.to(data.roomId).emit('youtube-event', data);
  });
  
  // Handle room leaving
  socket.on('leave-room', (roomId) => {
    console.log(`User ${socket.id} leaving room: ${roomId}`);
    
    socket.leave(roomId);
    
    // Remove user from room
    if (rooms[roomId]) {
      rooms[roomId] = rooms[roomId].filter(id => id !== socket.id);
      
      // Notify others in the room
      socket.to(roomId).emit('user-disconnected', socket.id);
      
      // Log remaining users
      console.log(`Remaining users in room ${roomId}:`, rooms[roomId]);
    }
    
    socket.roomId = null;
  });
  
  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    
    // Remove user from all rooms
    if (socket.roomId && rooms[socket.roomId]) {
      rooms[socket.roomId] = rooms[socket.roomId].filter(id => id !== socket.id);
      
      // Notify others in the room
      socket.to(socket.roomId).emit('user-disconnected', socket.id);
      
      // Log remaining users
      console.log(`Remaining users in room ${socket.roomId} after disconnect:`, rooms[socket.roomId]);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Signaling server running on port ${PORT}`);
});