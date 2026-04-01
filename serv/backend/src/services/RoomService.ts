import { prisma } from "../lib/prisma.js";

type CreateRoomInput = {
  isPublic?: boolean;
  name: string;
  ownerId: number;
};

type AddTrackToQueueInput = {
  roomId: number;
  track: {
    album: string;
    artist: string;
    name: string;
    path: string;
  };
  userId: number;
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

  static async addTrackToQueue({ roomId, track, userId }: AddTrackToQueueInput) {
    const [user, room, lastQueueItem] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true }
      }),
      prisma.room.findFirst({
        where: {
          id: roomId,
          OR: [
            { isPublic: true },
            { ownerId: userId },
            { invitedUsers: { some: { id: userId } } }
          ]
        },
        select: { id: true }
      }),
      prisma.queueItem.findFirst({
        where: { roomId },
        orderBy: {
          position: "desc"
        },
        select: { position: true }
      })
    ]);

    if (!user) {
      throw new Error("User not found");
    }

    if (!room) {
      throw new Error("Room not found or access denied");
    }

    const nextPosition = (lastQueueItem?.position ?? 0) + 1;

    return prisma.$transaction(async (tx) => {
      const createdTrack = await tx.track.create({
        data: {
          album: track.album,
          artist: track.artist,
          name: track.name,
          path: track.path
        }
      });

      return tx.queueItem.create({
        data: {
          position: nextPosition,
          roomId,
          trackId: createdTrack.id,
          voteCount: 0
        },
        include: {
          track: true
        }
      });
    });
  }
}
