import {z} from 'zod';

export const signupSchema = z.object({
    name: z.string().min(3),
    email: z.email(),
    password: z.string().min(6),
    role: z.enum(['admin', 'supervisor', 'agent', 'candidate']),
    supervisorId: z.string().optional()
});

export const loginSchema = z.object({
    email: z.email(),
    password: z.string()
});

export const createConversationSchema = z.object({
    supervisorId: z
    .string({
      error: 'supervisorId is required'
    })
    .min(1, 'supervisorId is required')
})

export const wsJoinSchema = z.object({
    conversationId: z.string()
});

export const wsSendMessageSchema = z.object({
    conversationId: z.string(),
    content: z.string().min(1)
});

export const assignAgentSchema = z.object({
  agentId: z
    .string({
      error: "agentId is required"
    })
    .min(1, "agentId is required")
});