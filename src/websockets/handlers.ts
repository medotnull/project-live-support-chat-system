import { Conversation, Message } from '../models/index.js';
import { wsJoinSchema, wsSendMessageSchema } from '../types/zod-schema.js';
import { addToRoom, removeFromRoom, broadcastToRoom, rooms, conversationMessages } from './state.js';
import mongoose from 'mongoose';

export const handleWsMessage = async (ws: any, msg: any) => {
  const { event, data } = msg;

  try {
    switch (event) {
      case 'JOIN_CONVERSATION':
        await handleJoin(ws, data);
        break;
      case 'SEND_MESSAGE':
        handleSendMessage(ws, data);
        break;
      case 'LEAVE_CONVERSATION':
        handleLeave(ws, data);
        break;
      case 'CLOSE_CONVERSATION':
        await handleClose(ws, data);
        break;
      default:
        ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Unknown event' } }));
    }
  } catch (err: any) {
    ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Invalid request schema' } }));
  }
};

const handleJoin = async (ws: any, data: any) => {
  try {
    const { conversationId } = wsJoinSchema.parse(data);
    const convId = new mongoose.Types.ObjectId(conversationId);
    const roomName = `conversation:${conversationId}`;

    const conversation = await Conversation.findById(convId);
    if (!conversation) {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Conversation not found' } }));
      return;
    }

    let allowed = false;
    if (ws.user.role === 'candidate' && conversation.candidateId.toString() === ws.user.userId) {
      allowed = true;
    } else if (ws.user.role === 'agent' && conversation.agentId?.toString() === ws.user.userId) {
      allowed = true;
      conversation.status = 'assigned';
      await conversation.save();
    }

    if (!allowed) {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Not allowed to access this conversation' } }));
      return;
    }

    if (ws.user.role === 'supervisor' || ws.user.role === 'admin') {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Forbidden for this role' } }));
      return;
    }

    if (!conversationMessages[conversationId]) {
      conversationMessages[conversationId] = [];
    }

    addToRoom(roomName, ws);
    ws.send(JSON.stringify({
      event: 'JOINED_CONVERSATION',
      data: { conversationId, status: conversation.status }
    }));
  } catch (err: any) {
    ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Invalid request schema' } }));
  }
};

const handleSendMessage = (ws: any, data: any) => {
  try {
    const { conversationId, content } = wsSendMessageSchema.parse(data);
    const roomName = `conversation:${conversationId}`;

    if (!ws.rooms.has(roomName)) {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'You must join the conversation first' } }));
      return;
    }

    if (ws.user.role !== 'candidate' && ws.user.role !== 'agent') {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Forbidden for this role' } }));
      return;
    }

    const message = {
      senderId: ws.user.userId,
      senderRole: ws.user.role,
      content,
      createdAt: new Date().toISOString()
    };

    if (!conversationMessages[conversationId]) {
        conversationMessages[conversationId] = [];
    }

    conversationMessages[conversationId].push(message);

    broadcastToRoom(roomName, {
      event: 'NEW_MESSAGE',
      data: { conversationId, ...message }
    }, ws);
  } catch (err: any) {
    ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Invalid request schema' } }));
  }
};

const handleLeave = (ws: any, data: any) => {
  try {
    const { conversationId } = wsJoinSchema.parse(data);
    const roomName = `conversation:${conversationId}`;

    if (ws.user.role !== 'candidate' && ws.user.role !== 'agent') {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Forbidden for this role' } }));
      return;
    }

    removeFromRoom(roomName, ws);
    ws.send(JSON.stringify({ event: 'LEFT_CONVERSATION', data: { conversationId } }));
  } catch (err) {
    ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Invalid request schema' } }));
  }
};

const handleClose = async (ws: any, data: any) => {
  try {
    const { conversationId } = wsJoinSchema.parse(data);
    const convId = new mongoose.Types.ObjectId(conversationId);
    const roomName = `conversation:${conversationId}`;

    if (ws.user.role !== 'agent') {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Forbidden for this role' } }));
      return;
    }

    const conversation = await Conversation.findById(convId);
    if (!conversation){
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Conversation not found' } }));
      return;
    }

    if (!conversation.agentId || conversation.agentId.toString() !== ws.user.userId) {
      ws.send(JSON.stringify({
        event: 'ERROR',
        data: { message: 'Not allowed to access this conversation' }
      }));
      return;
    }

    if (conversation.status === 'open') {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Conversation not yet assigned' } }));
      return;
    }

    if (conversation.status === 'closed') {
      ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Conversation already closed' } }));
      return;
    }

    const messages = conversationMessages[conversationId] || [];
    if (messages.length > 0) {
      await Message.insertMany(messages.map((msg: any) => ({
        conversationId: convId,
        senderId: new mongoose.Types.ObjectId(msg.senderId),
        senderRole: msg.senderRole,
        content: msg.content,
        createdAt: new Date(msg.createdAt)
      })));
    }

    conversation.status = 'closed';
    await conversation.save();

    broadcastToRoom(roomName, {
      event: 'CONVERSATION_CLOSED',
      data: { conversationId }
    }, ws);

    const room = rooms[roomName];
    if (room) {
      room.forEach((client: any) => {
        client.rooms.delete(roomName);
      });
      room.clear();
      delete rooms[roomName];
    }

    delete conversationMessages[conversationId];

    ws.send(JSON.stringify({ event: 'CONVERSATION_CLOSED', data: { conversationId } }));
  } catch (err: any) {
    ws.send(JSON.stringify({ event: 'ERROR', data: { message: 'Invalid request schema' } }));
  }
};

export const handleDisconnect = (ws: any) => {
  ws.rooms.forEach((roomName: string) => {
    const room = rooms[roomName];
    if (room) {
      room.delete(ws);
      if (room.size === 0) delete rooms[roomName];
    }
  });
};
