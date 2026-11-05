const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

let io = null;

exports.initSocket = (server) => {
  const origins = (process.env.CLIENT_URL || '').split(',').map((s) => s.trim()).filter(Boolean);
  io = new Server(server, { cors: { origin: origins.length ? origins : true } });

  io.use((socket, next) => {
    try {
      const decoded = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
      socket.userId = String(decoded.id);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.userId}`);
  });
};

exports.emitToUser = (userId, event, payload) => {
  if (io) io.to(`user:${userId}`).emit(event, payload);
};
