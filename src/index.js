require("dotenv").config();

const http = require("http");
const { Server } = require("socket.io");

const { connectDB } = require("./config/db");
const { createApp } = require("./app");
const { registerSocketHandlers } = require("./socket");

async function main() {
  const port = Number(process.env.PORT || 5000);

  await connectDB(process.env.MONGO_URI);

  const app = createApp();
  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
      credentials: true,
    },
  });

  registerSocketHandlers(io);

  server.listen(port, () => {
    console.log(`Server listening on port ${port}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});