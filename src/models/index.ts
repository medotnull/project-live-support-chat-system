import mongoose from "mongoose";

const UserSchema = new mongoose.Schema({
    name: {type: String, required: true},
    email: {type: String, required: true, unique: true},
    password: {type:String, required: true},
    role: {type: String, enum: ['admin', 'supervisor', 'agent', 'candidate'], required: true},
    supervisorId: {type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null}
});

const ConversationSchema = new mongoose.Schema({
    candidateId: {type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true},
    agentId: {type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null},
    supervisorId: {type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true},
    status: { type: String, enum: ['open', 'assigned', 'closed'], default: 'open' },
    createdAt: { type: Date, default: Date.now }
});

const MessageSchema = new mongoose.Schema({
    conversationId: {type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true},
    senderId: {type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true},
    senderRole: {type: String, enum: ['admin', 'candidate', 'agent', 'supervisor'], required: true},
    content: {type: String, required: true},
    createdAt: {type: Date, default: Date.now}
});

const User = mongoose.model('User', UserSchema);
const Conversation = mongoose.model('Conversation', ConversationSchema);
const Message = mongoose.model('Message', MessageSchema);

export {
    User,
    Conversation,
    Message,
};