import WebSocket, {WebSocketServer} from 'ws';
import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { handleWsMessage, handleDisconnect } from './handlers.js';

const JWT_SECRET = process.env.JWT_SECRET || 'chat-secret-key';

export const setupWebSocket = (server: any) => {
  const wss = new WebSocketServer({ server });

  wss.on('connection', async (ws: any, req: any) => {
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const token = url.searchParams.get('token');

    if (!token) {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Unauthorized or invalid token' } }));
      ws.close();
      return;
    }

    try {
      const decoded = jwt.verify(token, JWT_SECRET) as any;
      const user = await User.findById(decoded.userId).select('-password');

      if (!user) throw new Error('User not found');

      ws.user = { userId: user._id.toString(), role: user.role };
      ws.rooms = new Set();

      ws.on('message', (data: string) => {
        try {
          const msg = JSON.parse(data);
          handleWsMessage(ws, msg);
        } catch (err) {
          ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Invalid message format' } }));
        }
      });

      ws.on('close', () => handleDisconnect(ws));
    } catch (err) {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Unauthorized or invalid token' } }));
      ws.close();
    }
  });
};
