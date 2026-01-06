import express from 'express';
import { User, Conversation } from '../models/index.js';
import { authenticateToken } from '../middleware/auth.js';
import { hasRole } from '../middleware/rbac.js';

const router = express.Router();

router.get('/analytics', authenticateToken, hasRole(['admin']), async (req, res) => {
  try {
    const supervisors = await User.find({ role: 'supervisor' });
    const analytics = await Promise.all(
      supervisors.map(async (sup) => {
        const agentsCount = await User.countDocuments({ supervisorId: sup._id, role: 'agent' });
        const agents = await User.find({ supervisorId: sup._id, role: 'agent' }).select('_id');
        const agentIds = agents.map(a => a._id);
        const convsHandled = await Conversation.countDocuments({
          agentId: { $in: agentIds },
          status: 'closed'
        });

        return {
          supervisorId: sup._id,
          supervisorName: sup.name,
          agents: agentsCount,
          conversationsHandled: convsHandled
        };
      })
    );

    res.json({ success: true, data: analytics });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

export default router;
