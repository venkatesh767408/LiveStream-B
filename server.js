const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: [
      "http://localhost:5173",
      "https://d1234567890.cloudfront.net", // Update with your CloudFront URL
      "https://yourdomain.com", // Update with your domain
    ],
    methods: ["GET", "POST"],
  },
});

const rooms = new Map();

io.on("connection", (socket) => {
  console.log("🔗 User connected:", socket.id);

  socket.on("join-room", (roomId, role) => {
    if (role === "host") {
      if (rooms.has(roomId) && rooms.get(roomId).host) {
        console.log(`❌ Room ${roomId} already has a host`);
        socket.emit("error", { message: "Room already has a host" });
        return;
      }
      rooms.set(roomId, { host: socket.id, viewers: new Map() });
    } else {
      if (!rooms.has(roomId)) {
        rooms.set(roomId, { host: null, viewers: new Map() });
      }
      rooms.get(roomId).viewers.set(socket.id, { socketId: socket.id });
    }

    socket.join(roomId);
    console.log(`👤 User ${socket.id} joined room: ${roomId} as ${role || "viewer"}`);
    socket.emit("room-joined", { roomId });

    // If viewer joins and host exists, notify host to create an offer
    if (role === "viewer" && rooms.get(roomId).host) {
      io.to(rooms.get(roomId).host).emit("new-viewer", { viewerId: socket.id });
    }
  });

  socket.on("offer", ({ roomId, offer, viewerId }) => {
    console.log(`📡 Offer from ${socket.id} to viewer ${viewerId} in room ${roomId}`);
    // Store offer for the specific viewer
    if (rooms.has(roomId) && rooms.get(roomId).viewers.has(viewerId)) {
      rooms.get(roomId).viewers.get(viewerId).offer = offer;
      io.to(viewerId).emit("offer", { offer, hostId: socket.id });
    }
  });

  socket.on("answer", ({ roomId, answer, hostId }) => {
    console.log(`✅ Answer from ${socket.id} to host ${hostId} in room ${roomId}`);
    io.to(hostId).emit("answer", { answer, viewerId: socket.id });
  });

  socket.on("ice-candidate", ({ roomId, candidate, to }) => {
    console.log(`❄️ ICE candidate from ${socket.id} to ${to} in room ${roomId}`);
    io.to(to).emit("ice-candidate", { candidate, from: socket.id });
  });

  socket.on("disconnect", () => {
    console.log(`❌ User disconnected: ${socket.id}`);
    for (const [roomId, room] of rooms) {
      if (room.host === socket.id) {
        console.log(`Host disconnected from room ${roomId}`);
        rooms.delete(roomId);
        io.to(roomId).emit("host-disconnected");
      } else if (room.viewers.has(socket.id)) {
        room.viewers.delete(socket.id);
        console.log(`Viewer ${socket.id} left room ${roomId}`);
        if (room.host) {
          io.to(room.host).emit("viewer-disconnected", { viewerId: socket.id });
        }
      }
    }
  });
});
 app.use("/",(req, res) =>{
  res.send("APi is working");
 })
server.listen(5000, () => {
  console.log("✅ Server running on http://localhost:5000");
});