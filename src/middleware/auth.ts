import jwt from 'jsonwebtoken';
import {User} from '../models/index.js' 
import type { Request, Response, NextFunction } from "express";
const JWT_SECRET = process.env.JWT_SECRET || 'chat-secret-key';


export const authenticateToken = async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers['authorization'];
    
    const token = authHeader && authHeader.split(' ')[1];


    if (!token) return res.status(401).json({ 
    success: false, 
    error: 'Unauthorized, token missing or invalid' });

    try{
        const decoded = jwt.verify(token, JWT_SECRET) as any;

        const userDoc = await User.findById(decoded.userId).lean();

        if (!userDoc) return res.status(401).json({
            success: false,
            error: 'Unauthorized, token missing or invalid'
        });

        (req as any).user = { _id: userDoc._id.toString(), role: userDoc.role }

        next();
    } catch (err) {
        res.status(401).json({
            success: false,
            error: 'Unauthorized, token missing or invalid'
        })
    }

}