require('dotenv').config();
const http = require('http');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { initSocket } = require('./src/utils/socket');
const ensureAdmin = require('./src/utils/ensureAdmin');
const { verifyMailer } = require('./src/utils/mailer');

const PORT = process.env.PORT || 5000;

(async () => {
  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET is missing. Copy .env.example to .env and fill it in.');
    process.exit(1);
  }
  await connectDB();
  await ensureAdmin().catch((e) => console.error('[admin] setup failed:', e.message));
  verifyMailer();
  const server = http.createServer(app);
  initSocket(server);
  server.listen(PORT, () => console.log(`CareSync API + realtime running on port ${PORT}`));
})();
