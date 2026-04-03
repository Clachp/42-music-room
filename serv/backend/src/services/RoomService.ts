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
  userId: number;
  voteStatus: VoteStatus;
};

type RemoveQueueItemInput = {
  queueItemId: number;
  userId: number;
};

type RoomPlaybackInput = {
  roomId: number;
  userId: number;
};

type RoomPlaybackTrack = {
  album: string;
  artist: string;
  name: string;
  path: string;
};

type RoomPlaybackState = {
  currentTrack: RoomPlaybackTrack | null;
  history: RoomPlaybackTrack[];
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
  private static roomPlaybackStates = new Map<number, RoomPlaybackState>();

  private static withUserVote<
    T extends {
      votes?: Array<{
        voteStatus: VoteStatus;
      }>;
    }
  >(queueItems: T[]) {
    return queueItems.map(({ votes, ...queueItem }) => ({
      ...queueItem,
      userVote: votes?.[0]?.voteStatus ?? null
    }));
  }

  private static getPlaybackState(roomId: number) {
    const existingState = this.roomPlaybackStates.get(roomId);

    if (existingState) {
      return existingState;
    }

    const nextState: RoomPlaybackState = {
      currentTrack: null,
      history: []
    };

    this.roomPlaybackStates.set(roomId, nextState);
    return nextState;
  }

  private static toPlaybackTrack(track: {
    album: string;
    artist: string;
    name: string;
    path: string;
  }): RoomPlaybackTrack {
    return {
      album: track.album,
      artist: track.artist,
      name: track.name,
      path: track.path
    };
  }

  private static async ensureRoomAccess(roomId: number, userId: number) {
    return prisma.room.findFirst({
      where: accessibleRoomWhere(roomId, userId),
      select: { id: true }
    });
  }

  private static async normalizeQueuePositions(
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    roomId: number
  ) {
    const queueItems = await tx.queueItem.findMany({
      where: { roomId },
      include: {
        track: true
      },
      orderBy: [{ position: "asc" }, { id: "asc" }]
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
  }

  private static async consumeNextQueueTrack(roomId: number) {
    return prisma.$transaction(async (tx) => {
      const nextQueueItem = await tx.queueItem.findFirst({
        where: { roomId },
        include: {
          track: true
        },
        orderBy: [{ position: "asc" }, { id: "asc" }]
      });

      if (!nextQueueItem) {
        return null;
      }

      await tx.vote.deleteMany({
        where: { queueItemId: nextQueueItem.id }
      });

      await tx.queueItem.delete({
        where: { id: nextQueueItem.id }
      });

      await tx.track.delete({
        where: { id: nextQueueItem.trackId }
      });

      await this.normalizeQueuePositions(tx, roomId);
      return this.toPlaybackTrack(nextQueueItem.track);
    });
  }

  private static async prependTrackToQueue(roomId: number, track: RoomPlaybackTrack) {
    await prisma.$transaction(async (tx) => {
      await tx.queueItem.updateMany({
        where: { roomId },
        data: {
          position: {
            increment: 1
          }
        }
      });

      const createdTrack = await tx.track.create({
        data: {
          album: track.album,
          artist: track.artist,
          name: track.name,
          path: track.path
        }
      });

      await tx.queueItem.create({
        data: {
          downvote: 0,
          position: 1,
          roomId,
          trackId: createdTrack.id,
          upvote: 0
        }
      });
    });
  }

  private static async buildRoomPlaybackResponse(roomId: number, userId: number) {
    const queue = await this.getQueue(roomId, userId);

    if (!queue) {
      return null;
    }

    const playbackState = this.getPlaybackState(roomId);
    const upcomingTracks = queue.map((queueItem) => this.toPlaybackTrack(queueItem.track));

    return {
      currentTrack: playbackState.currentTrack,
      hasCustomQueue: Boolean(playbackState.currentTrack || upcomingTracks.length > 0),
      historyLength: playbackState.history.length,
      upcomingTracks
    };
  }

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
        track: true,
        votes: {
          where: { userId },
          select: {
            voteStatus: true
          },
          take: 1
        }
      },
      orderBy: [
        { position: "asc" },
        { id: "asc" }
      ]
    });

    return sortQueueItems(this.withUserVote(queueItems));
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

  static async voteOnQueueItem({ queueItemId, userId, voteStatus }: VoteOnQueueItemInput) {
    return prisma.$transaction(async (tx) => {
      const [user, queueItem] = await Promise.all([
        tx.user.findUnique({
          where: { id: userId },
          select: { id: true }
        }),
        tx.queueItem.findUnique({
          where: { id: queueItemId },
          select: {
            id: true,
            roomId: true
          }
        })
      ]);

      if (!user || !queueItem) {
        return null;
      }

      const room = await tx.room.findFirst({
        where: accessibleRoomWhere(queueItem.roomId, userId),
        select: { id: true }
      });

      if (!room) {
        return null;
      }

      const existingVote = await tx.vote.findFirst({
        where: {
          queueItemId,
          roomId: queueItem.roomId,
          userId
        },
        select: {
          id: true,
          voteStatus: true
        }
      });

      if (existingVote?.voteStatus === voteStatus) {
        await Promise.all([
          tx.vote.delete({
            where: { id: existingVote.id }
          }),
          tx.queueItem.update({
            where: { id: queueItemId },
            data:
              voteStatus === "upvote"
                ? {
                    upvote: {
                      decrement: 1
                    }
                  }
                : {
                    downvote: {
                      decrement: 1
                    }
                  }
          })
        ]);
      } else if (existingVote) {
        await Promise.all([
          tx.vote.update({
            where: { id: existingVote.id },
            data: { voteStatus }
          }),
          tx.queueItem.update({
            where: { id: queueItemId },
            data:
              voteStatus === "upvote"
                ? {
                    upvote: {
                      increment: 1
                    },
                    downvote: {
                      decrement: 1
                    }
                  }
                : {
                    upvote: {
                      decrement: 1
                    },
                    downvote: {
                      increment: 1
                    }
                  }
          })
        ]);
      } else {
        await Promise.all([
          tx.vote.create({
            data: {
              queueItemId,
              roomId: queueItem.roomId,
              userId,
              voteStatus
            }
          }),
          tx.queueItem.update({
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
          })
        ]);
      }

      await this.normalizeQueuePositions(tx, queueItem.roomId);

      const updatedQueueItems = await tx.queueItem.findMany({
        where: { roomId: queueItem.roomId },
        include: {
          track: true,
          votes: {
            where: { userId },
            select: {
              voteStatus: true
            },
            take: 1
          }
        },
        orderBy: [{ position: "asc" }, { id: "asc" }]
      });

      return sortQueueItems(this.withUserVote(updatedQueueItems));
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

      await tx.vote.deleteMany({
        where: { queueItemId }
      });

      await tx.queueItem.delete({
        where: { id: queueItemId }
      });

      await tx.track.delete({
        where: { id: queueItem.trackId }
      });

      return this.normalizeQueuePositions(tx, queueItem.roomId);
    });
  }

  static async getRoomPlayback({ roomId, userId }: RoomPlaybackInput) {
    const room = await this.ensureRoomAccess(roomId, userId);

    if (!room) {
      return null;
    }

    return this.buildRoomPlaybackResponse(roomId, userId);
  }

  static async startRoomPlayback({ roomId, userId }: RoomPlaybackInput) {
    const room = await this.ensureRoomAccess(roomId, userId);

    if (!room) {
      return null;
    }

    const playbackState = this.getPlaybackState(roomId);

    if (!playbackState.currentTrack) {
      playbackState.currentTrack = await this.consumeNextQueueTrack(roomId);
    }

    return this.buildRoomPlaybackResponse(roomId, userId);
  }

  static async playNextRoomTrack({ roomId, userId }: RoomPlaybackInput) {
    const room = await this.ensureRoomAccess(roomId, userId);

    if (!room) {
      return null;
    }

    const playbackState = this.getPlaybackState(roomId);
    const nextTrack = await this.consumeNextQueueTrack(roomId);

    if (nextTrack) {
      if (playbackState.currentTrack) {
        playbackState.history.push(playbackState.currentTrack);
      }

      playbackState.currentTrack = nextTrack;
    }

    return this.buildRoomPlaybackResponse(roomId, userId);
  }

  static async playPreviousRoomTrack({ roomId, userId }: RoomPlaybackInput) {
    const room = await this.ensureRoomAccess(roomId, userId);

    if (!room) {
      return null;
    }

    const playbackState = this.getPlaybackState(roomId);
    const previousTrack = playbackState.history.pop();

    if (previousTrack) {
      if (playbackState.currentTrack) {
        await this.prependTrackToQueue(roomId, playbackState.currentTrack);
      }

      playbackState.currentTrack = previousTrack;
    }

    return this.buildRoomPlaybackResponse(roomId, userId);
  }
}
