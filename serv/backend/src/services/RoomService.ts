import { prisma } from "../lib/prisma.js";

type CreateRoomInput = {
  isPublic?: boolean;
  name: string;
  ownerId: number;
};

export class RoomService {
  static createRoom({ name, ownerId, isPublic = true }: CreateRoomInput) {
    return prisma.room.create({
      data: {
        name,
        isPublic,
        owner: {
          connect: { id: ownerId }
        }
      },
      include: {
        owner: true
      }
    });
  }

  static getRoomsForUser(userId: number) {
    return prisma.room.findMany({
      where: {
        OR: [
          { isPublic: true },
          { invitedUsers: { some: { id: userId } } }
        ]
      },
      include: {
        owner: true
      }
    });
  }

  static async getRoomDetails(userId: number, roomId?: number) {
    let resolvedRoomId = roomId;

    if (!resolvedRoomId) {
      const ownedRoom = await prisma.room.findUnique({
        where: { ownerId: userId },
        select: { id: true }
      });

      if (!ownedRoom) {
        return {
          roomId: null,
          name: null,
          queue: []
        };
      }

      resolvedRoomId = ownedRoom.id;
    }

    const room = await prisma.room.findFirst({
      where: {
        id: resolvedRoomId,
        OR: [
          { isPublic: true },
          { ownerId: userId },
          { invitedUsers: { some: { id: userId } } }
        ]
      },
      include: {
        queue: {
          include: {
            track: true
          },
          orderBy: {
            voteCount: "desc"
          }
        }
      }
    });

    if (!room) {
      return null;
    }

    return {
      roomId: room.id,
      name: room.name,
      queue: room.queue
    };
  }
}
