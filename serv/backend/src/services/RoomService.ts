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

type VoteStatus = "upvote" | "downvote";

type VoteOnQueueItemInput = {
  queueItemId: number;
  voteStatus: VoteStatus;
};

type RemoveQueueItemInput = {
  queueItemId: number;
  userId: number;
};

const accessibleRoomWhere = (roomId: number, userId: number) => ({
  id: roomId,
  OR: [
    { isPublic: true },
    { ownerId: userId },
    { invitedUsers: { some: { id: userId } } }
  ]
});

const sortQueueItems = <
  T extends {
    downvote: number;
    id: number;
    position: number;
    upvote: number;
  }
>(
  queueItems: T[]
) =>
  [...queueItems].sort((left, right) => {
    const scoreDifference =
      right.upvote - right.downvote - (left.upvote - left.downvote);

    if (scoreDifference !== 0) {
      return scoreDifference;
    }

    if (left.position !== right.position) {
      return left.position - right.position;
    }

    return left.id - right.id;
  });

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
        select: { id: true, ownerId: true }
      });

      if (!ownedRoom) {
        return {
          ownerId: null,
          roomId: null,
          name: null,
          queue: []
        };
      }

      resolvedRoomId = ownedRoom.id;
    }

    const room = await prisma.room.findFirst({
      where: accessibleRoomWhere(resolvedRoomId, userId),
      select: {
        id: true,
        name: true,
        ownerId: true
      }
    });

    if (!room) {
      return null;
    }

    return {
      ownerId: room.ownerId,
      roomId: room.id,
      name: room.name,
      queue: await this.getQueue(resolvedRoomId, userId)
    };
  }

  static async getQueue(roomId: number, userId: number) {
    const room = await prisma.room.findFirst({
      where: accessibleRoomWhere(roomId, userId),
      select: { id: true }
    });

    if (!room) {
      return null;
    }

    const queueItems = await prisma.queueItem.findMany({
      where: { roomId },
      include: {
        track: true
      },
      orderBy: [
        { position: "asc" },
        { id: "asc" }
      ]
    });

    return sortQueueItems(queueItems);
  }

  static async addTrackToQueue({ roomId, track, userId }: AddTrackToQueueInput) {
    const [user, room, lastQueueItem] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true }
      }),
      prisma.room.findFirst({
        where: accessibleRoomWhere(roomId, userId),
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
          downvote: 0,
          position: nextPosition,
          roomId,
          trackId: createdTrack.id,
          upvote: 0
        },
        include: {
          track: true
        }
      });
    });
  }

  static async voteOnQueueItem({ queueItemId, voteStatus }: VoteOnQueueItemInput) {
    return prisma.$transaction(async (tx) => {
      const queueItem = await tx.queueItem.findUnique({
        where: { id: queueItemId },
        select: {
          id: true,
          roomId: true
        }
      });

      if (!queueItem) {
        return null;
      }

      await tx.queueItem.update({
        where: { id: queueItemId },
        data:
          voteStatus === "upvote"
            ? {
                upvote: {
                  increment: 1
                }
              }
            : {
                downvote: {
                  increment: 1
                }
              }
      });

      const queueItems = await tx.queueItem.findMany({
        where: { roomId: queueItem.roomId },
        include: {
          track: true
        },
        orderBy: [
          { position: "asc" },
          { id: "asc" }
        ]
      });

      const orderedQueueItems = sortQueueItems(queueItems);

      await Promise.all(
        orderedQueueItems.map((item, index) => {
          const nextPosition = index + 1;

          if (item.position === nextPosition) {
            return Promise.resolve(item);
          }

          return tx.queueItem.update({
            where: { id: item.id },
            data: { position: nextPosition }
          });
        })
      );

      return orderedQueueItems.map((item, index) => ({
        ...item,
        position: index + 1
      }));
    });
  }

  static async removeQueueItem({ queueItemId, userId }: RemoveQueueItemInput) {
    return prisma.$transaction(async (tx) => {
      const queueItem = await tx.queueItem.findUnique({
        where: { id: queueItemId },
        select: {
          id: true,
          roomId: true,
          trackId: true
        }
      });

      if (!queueItem) {
        return null;
      }

      const room = await tx.room.findFirst({
        where: accessibleRoomWhere(queueItem.roomId, userId),
        select: { id: true }
      });

      if (!room) {
        return null;
      }

      await tx.queueItem.delete({
        where: { id: queueItemId }
      });

      await tx.track.delete({
        where: { id: queueItem.trackId }
      });

      const queueItems = await tx.queueItem.findMany({
        where: { roomId: queueItem.roomId },
        include: {
          track: true
        },
        orderBy: [
          { position: "asc" },
          { id: "asc" }
        ]
      });

      const orderedQueueItems = sortQueueItems(queueItems);

      await Promise.all(
        orderedQueueItems.map((item, index) => {
          const nextPosition = index + 1;

          if (item.position === nextPosition) {
            return Promise.resolve(item);
          }

          return tx.queueItem.update({
            where: { id: item.id },
            data: { position: nextPosition }
          });
        })
      );

      return orderedQueueItems.map((item, index) => ({
        ...item,
        position: index + 1
      }));
    });
  }
}
