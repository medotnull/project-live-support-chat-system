import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { signupSchema, loginSchema } from '../types/zod-schema.js';
import { authenticateToken } from '../middleware/auth.js';
import mongoose from 'mongoose';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'chat-secret-key';

router.post('/signup', async (req, res) => {
  try {
    const { name, email, password, role, supervisorId } = signupSchema.parse(req.body);

    if (role === 'agent' && !supervisorId) {
      return res.status(400).json({ success: false, error: 'supervisorId required for agent role' });
    }

    if (role === 'agent' && supervisorId) {
      const supervisor = await User.findById(new mongoose.Types.ObjectId(supervisorId));
      if (!supervisor || supervisor.role !== 'supervisor') {
        return res.status(400).json({ success: false, error: 'Invalid supervisor role' });
      }
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ success: false, error: 'Email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = new User({
      name,
      email,
      password: passwordHash,
      role,
      supervisorId: supervisorId ? new mongoose.Types.ObjectId(supervisorId) : null
    });
    await user.save();

    res.status(201).json({
      success: true,
      data: { _id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch (err: any) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, error: 'Invalid request schema' });
    }
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = await User.findOne({ email });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }

    const token = jwt.sign({ userId: user._id, role: user.role }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ success: true, data: { token } });
  } catch (err: any) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, error: 'Invalid request schema' });
    }
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

router.get('/me', authenticateToken, async (req: any, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }
    res.json({
      success: true,
      data: { _id: user._id, name: user.name, email: user.email, role: user.role }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

export default router;
