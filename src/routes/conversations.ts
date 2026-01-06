import express from 'express';
import mongoose from 'mongoose';
import { Conversation, User, Message } from '../models/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { hasRole } from '../middleware/rbac.js';
import { createConversationSchema, assignAgentSchema } from '../types/zod-schema.js';
import { conversationMessages } from '../websockets/state.js';

const router = express.Router();

router.post('/', authenticateToken, hasRole(['candidate']), async (req: any, res) => {
  try {
    const { supervisorId } = createConversationSchema.parse(req.body);
    const candidateId = req.user._id;

    const existing = await Conversation.findOne({
      candidateId: new mongoose.Types.ObjectId(candidateId),
      status: { $in: ['open', 'assigned'] }
    });

    if (existing) {
      return res.status(409).json({ success: false, error: 'Candidate already has an active conversation' });
    }

    const supervisor = await User.findById(new mongoose.Types.ObjectId(supervisorId));
    if (!supervisor || supervisor.role !== 'supervisor') {
      return res.status(404).json({ success: false, error: 'Supervisor not found' });
    }

    const conversation = new Conversation({
      candidateId: new mongoose.Types.ObjectId(candidateId),
      supervisorId: new mongoose.Types.ObjectId(supervisorId)
    });
    await conversation.save();

    res.status(201).json({
      success: true,
      data: { _id: conversation._id, status: conversation.status, supervisorId: conversation.supervisorId }
    });
  } catch (err: any) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, error: 'Invalid request schema' });
    }
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

router.post('/:id/assign', authenticateToken, hasRole(['supervisor']), async (req: any, res) => {
  try {
    const { agentId } = assignAgentSchema.parse(req.body);
    const convId = new mongoose.Types.ObjectId(req.params.id);

    const conversation = await Conversation.findById(convId);
    if (!conversation) {
      return res.status(404).json({ success: false, error: 'Conversation not found' });
    }

    const agent = await User.findById(new mongoose.Types.ObjectId(agentId));
    if (!agent || agent.role !== 'agent') {
      return res.status(404).json({ success: false, error: 'Agent not found' });
    }

    if (agent.supervisorId?.toString() !== req.user._id) {
      return res.status(403).json({ success: false, error: "Agent doesn't belong to you" });
    }

    conversation.agentId = new mongoose.Types.ObjectId(agentId);
    await conversation.save();

    res.json({
      success: true,
      data: { conversationId: conversation._id, agentId, supervisorId: conversation.supervisorId }
    });
  } catch (err: any) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, error: 'Invalid request schema' });
    }
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

router.get('/:id', authenticateToken, async (req: any, res) => {
  try {
    const convId = new mongoose.Types.ObjectId(req.params.id);
    const conversation = await Conversation.findById(convId);

    if (!conversation) {
      return res.status(404).json({ success: false, error: 'Conversation not found' });
    }

    const userIds = [
      conversation.candidateId.toString(),
      conversation.agentId?.toString(),
      conversation.supervisorId.toString()
    ].filter(Boolean);

    if (req.user.role !== 'admin' && !userIds.includes(req.user._id)) {
      return res.status(403).json({ success: false, error: 'Forbidden, insufficient permissions' });
    }

    let messages: any[] = [];
    if (conversation.status === 'closed') {
      messages = await Message.find({ conversationId: convId }).sort({ createdAt: 1 }).lean();
    } else if (conversation.status === 'assigned') {
      messages = conversationMessages[convId.toString()] || [];
    }

    res.json({
      success: true,
      data: {
        _id: conversation._id,
        status: conversation.status,
        agentId: conversation.agentId,
        supervisorId: conversation.supervisorId,
        candidateId: conversation.candidateId,
        messages
      }
    });
  } catch (err) {
    res.status(404).json({ success: false, error: 'Conversation not found' });
  }
});

router.post('/:id/close', authenticateToken, hasRole(['admin', 'supervisor']), async (req: any, res) => {
  try {
    const convId = new mongoose.Types.ObjectId(req.params.id);
    const conversation = await Conversation.findById(convId);

    if (!conversation) {
      return res.status(404).json({ success: false, error: 'Conversation not found' });
    }

    if (conversation.status !== 'open') {
      return res.status(400).json({ success: false, error: 'Conversation status must be open' });
    }

    conversation.status = 'closed';
    await conversation.save();

    res.json({ success: true, data: { conversationId: convId, status: 'closed' } });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

export default router;
