import express from 'express';
import { createServer } from 'http';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.js';
import conversationRoutes from './routes/conversations.js';
import adminRoutes from './routes/admin.js';
import { setupWebSocket } from './websockets/index.js';

dotenv.config();

const app = express();
const server = createServer(app);

const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/support-platform';

app.use(cors());
app.use(express.json());

mongoose.connect(MONGO_URI).then(() =>
    console.log('MongoDB connected')
);

app.use('/auth', authRoutes);
app.use('/conversations', conversationRoutes);
app.use('/admin', adminRoutes);

setupWebSocket(server);

server.listen(PORT, () => 
    console.log(`Server on port ${PORT}`)
);
