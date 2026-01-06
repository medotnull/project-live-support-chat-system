
export const rooms: Record<string, Set<any>> = {};
export const conversationMessages: Record<string, Array<{
  senderId: string;
  senderRole: string;
  content: string;
  createdAt: string;
}>> = {};

export const addToRoom = (roomName: string, ws: any): void => {
  if (!rooms[roomName]) rooms[roomName] = new Set();
  rooms[roomName].add(ws);
  ws.rooms.add(roomName);
};

export const removeFromRoom = (roomName: string, ws: any): void => {
  const room = rooms[roomName];
  if (room) {
    room.delete(ws);
    ws.rooms.delete(roomName);
    if (room.size === 0) delete rooms[roomName];
  }
};

export const broadcastToRoom = (roomName: string, message: any, excludeWs?: any): void => {
  const room = rooms[roomName];
  if (room) {
    room.forEach((client: any) => {
      if (client !== excludeWs && client.readyState === 1) {
        client.send(JSON.stringify(message));
      }
    });
  }
};
