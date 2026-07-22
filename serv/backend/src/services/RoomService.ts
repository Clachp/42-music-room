import { prisma } from "@lib/prisma";
import { OauthService } from "./OauthService.js";
import { SpotifyService } from "./SpotifyService.js";
import { NotFoundError } from "@lib/errors";

type CreateRoomInput = {
  isPublic?: boolean;
  name: string;
  ownerId: string;
  spotifySession: {
    accessToken: string;
    expiresAt: number;
    refreshToken?: string;
    scope: string;
    tokenType: string;
  };
};

type AddTrackToQueueInput = {
  roomId: number;
  track: {
    album: string;
    artist: string;
    name: string;
    path: string;
  };
  userId: string;
};

type VoteStatus = "upvote" | "downvote";

type VoteOnQueueItemInput = {
  queueItemId: number;
  userId: string;
  voteStatus: VoteStatus;
};

type RemoveQueueItemInput = {
  queueItemId: number;
  userId: string;
};

type RoomPlaybackInput = {
  roomId: number;
  userId: string;
};

type RoomPlaybackTrack = {
  album: string;
  artist: string;
  name: string;
  path: string;
};

type RoomPlaybackState = {
  currentTrack: RoomPlaybackTrack | null;
};

type RoomQueueSnapshotItem = {
  downvote: number;
  id: number;
  position: number;
  roomId: number;
  track: {
    album: string;
    artist: string;
    id: number;
    name: string;
    path: string;
  };
  trackId: number;
  upvote: number;
  userVote: VoteStatus | null;
};

type RoomLiveState = {
  name: string | null;
  ownerId: string | null;
  isPublic: boolean | null;
  queue: RoomQueueSnapshotItem[];
  roomId: number | null;
  roomPlayback: {
    currentTrack: RoomPlaybackTrack | null;
    hasCustomQueue: boolean;
    upcomingTracks: RoomPlaybackTrack[];
  } | null;
  spotifyPlayback: {
    is_playing?: boolean;
    item: unknown | null;
    progress_ms?: number;
  } | null;
};

type RoomSpotifyCredentials = {
  accessToken: string;
  expiresAt: Date | null;
  refreshToken: string | null;
  scope: string | null;
  tokenType: string;
};

const accessibleRoomWhere = (roomId: number, userId: string) => ({
  id: roomId,
  OR: [
    { isPublic: true },
    { ownerId: userId },
    { invitedUsers: { some: { id: userId } } },
    { delegations: { some: { delegateId: userId, status: "ACCEPTED" } } }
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
  private static roomSubscribers = new Map<
    number,
    Set<{
      send: (payload: string) => void;
      userId: string;
    }>
  >();
  private static readonly spotifyExpiryBufferMs = 60_000;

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
      currentTrack: null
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

  private static async ensureRoomAccess(roomId: number, userId: string) {
    return prisma.room.findFirst({
      where: accessibleRoomWhere(roomId, userId),
      select: { id: true }
    });
  }

  static async canControlRoomPlayback(roomId: number, userId: string) {
    const room = await prisma.room.findFirst({
      where: {
        id: roomId,
        OR: [
          { ownerId: userId },
          {
            delegations: {
              some: {
                delegateId: userId,
                role: "COHOST",
                status: "ACCEPTED"
              }
            }
          }
        ]
      },
      select: { id: true }
    });

    return Boolean(room);
  }

  private static toRoomSpotifyCredentials(room: {
    spotifyAccessToken: string | null;
    spotifyExpiresAt: Date | null;
    spotifyRefreshToken: string | null;
    spotifyScope: string | null;
    spotifyTokenType: string | null;
  }): RoomSpotifyCredentials | null {
    if (!room.spotifyAccessToken) {
      return null;
    }

    return {
      accessToken: room.spotifyAccessToken,
      expiresAt: room.spotifyExpiresAt,
      refreshToken: room.spotifyRefreshToken,
      scope: room.spotifyScope,
      tokenType: room.spotifyTokenType ?? "Bearer"
    };
  }

  private static hasSpotifyTokenExpired(credentials: RoomSpotifyCredentials) {
    if (!credentials.expiresAt) {
      return false;
    }

    return credentials.expiresAt.getTime() <= Date.now() + this.spotifyExpiryBufferMs;
  }

  static async getRoomSpotifyCredentials(roomId: number, userId: string) {
    const room = await prisma.room.findFirst({
      where: accessibleRoomWhere(roomId, userId),
      select: {
        id: true,
        spotifyAccessToken: true,
        spotifyExpiresAt: true,
        spotifyRefreshToken: true,
        spotifyScope: true,
        spotifyTokenType: true
      }
    });

    if (!room) {
      return null;
    }

    const credentials = this.toRoomSpotifyCredentials(room);

    if (!credentials) {
      throw new Error("Spotify is not configured for this room.");
    }

    if (!this.hasSpotifyTokenExpired(credentials)) {
      return credentials;
    }

    if (!credentials.refreshToken) {
      throw new Error("The Spotify session for this room has expired. Please reconnect it.");
    }

    const refreshedTokens = await OauthService.refreshSpotifyAccessToken(credentials.refreshToken);
    const updatedRoom = await prisma.room.update({
      where: { id: room.id },
      data: {
        spotifyAccessToken: refreshedTokens.access_token,
        spotifyExpiresAt: new Date(Date.now() + refreshedTokens.expires_in * 1000),
        spotifyRefreshToken: refreshedTokens.refresh_token ?? credentials.refreshToken,
        spotifyScope: refreshedTokens.scope,
        spotifyTokenType: refreshedTokens.token_type
      },
      select: {
        spotifyAccessToken: true,
        spotifyExpiresAt: true,
        spotifyRefreshToken: true,
        spotifyScope: true,
        spotifyTokenType: true
      }
    });

    const nextCredentials = this.toRoomSpotifyCredentials(updatedRoom);

    if (!nextCredentials) {
      throw new Error("Spotify is not configured for this room.");
    }

    return nextCredentials;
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
    return prisma.$transaction(async (tx: any) => {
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

  private static async buildRoomPlaybackResponse(roomId: number, userId: string) {
    const queue = await this.getQueue(roomId, userId);

    if (!queue) {
      return null;
    }

    const playbackState = this.getPlaybackState(roomId);
    const upcomingTracks = queue.map((queueItem) => this.toPlaybackTrack(queueItem.track));

    return {
      currentTrack: playbackState.currentTrack,
      hasCustomQueue: Boolean(playbackState.currentTrack || upcomingTracks.length > 0),
      upcomingTracks
    };
  }

  static createRoom({ name, ownerId, isPublic = true, spotifySession }: CreateRoomInput) {
    return prisma.room.create({
      data: {
        name,
        isPublic,
        spotifyAccessToken: spotifySession.accessToken,
        spotifyExpiresAt: new Date(spotifySession.expiresAt),
        spotifyRefreshToken: spotifySession.refreshToken ?? null,
        spotifyScope: spotifySession.scope,
        spotifyTokenType: spotifySession.tokenType,
        owner: {
          connect: { id: ownerId }
        }
      },
      include: {
        owner: true
      }
    });
  }

  static async updateRoomVisibility(userId: string, roomId: number, isPublic: boolean) {
    const room = await prisma.room.findUnique({ where: { id: roomId } });
    if (!room || room.ownerId !== userId) {
      throw new NotFoundError("Room");
    }

    return prisma.room.update({
      where: { id: roomId },
      data: { isPublic }
    });
  }

  static getRoomsForUser(userId: string) {
    return prisma.room.findMany({
      where: {
        OR: [
          { isPublic: true },
          { ownerId: userId },
          { invitedUsers: { some: { id: userId } } },
          { delegations: { some: { delegateId: userId, status: "ACCEPTED" } } }
        ]
      },
      select: {
        id: true,
        name: true,
        isPublic: true,
        ownerId: true,
        owner: {
          select: { id: true, name: true, email: true }
        }
      }
    });
  }

  static async getRoomDetails(userId: string, roomId?: number) {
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
          isPublic: null,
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
        ownerId: true,
        isPublic: true
      }
    });

    if (!room) {
      return null;
    }

    return {
      ownerId: room.ownerId,
      roomId: room.id,
      name: room.name,
      isPublic: room.isPublic,
      queue: await this.getQueue(resolvedRoomId, userId)
    };
  }

  static async getQueue(roomId: number, userId: string) {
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

  static async getRoomLiveState(roomId: number, userId: string): Promise<RoomLiveState | null> {
    const room = await this.getRoomDetails(userId, roomId);

    if (!room?.roomId) {
      return null;
    }

    let spotifyPlayback: RoomLiveState["spotifyPlayback"] = null;

    try {
      spotifyPlayback = await SpotifyService.getCurrentlyPlaying({
        roomId,
        userId
      }) as RoomLiveState["spotifyPlayback"];
    } catch (error) {
      console.error(error);
    }

    return {
      name: room.name,
      ownerId: room.ownerId,
      isPublic: room.isPublic,
      queue: room.queue ?? [],
      roomId: room.roomId,
      roomPlayback: await this.getRoomPlayback({ roomId, userId }),
      spotifyPlayback
    };
  }

  static getQueueItemRoomId(queueItemId: number) {
    return prisma.queueItem.findUnique({
      where: { id: queueItemId },
      select: { roomId: true }
    });
  }

  static subscribeToRoom(roomId: number, userId: string, send: (payload: string) => void) {
    const roomSubscribers = this.roomSubscribers.get(roomId) ?? new Set();
    const subscriber = { send, userId };
    roomSubscribers.add(subscriber);
    this.roomSubscribers.set(roomId, roomSubscribers);

    return () => {
      const currentSubscribers = this.roomSubscribers.get(roomId);

      if (!currentSubscribers) {
        return;
      }

      currentSubscribers.delete(subscriber);

      if (currentSubscribers.size === 0) {
        this.roomSubscribers.delete(roomId);
      }
    };
  }

  static async broadcastRoomState(roomId: number) {
    const subscribers = this.roomSubscribers.get(roomId);

    if (!subscribers || subscribers.size === 0) {
      return;
    }

    await Promise.all(
      [...subscribers].map(async ({ send, userId }) => {
        const roomState = await this.getRoomLiveState(roomId, userId);

        if (!roomState) {
          return;
        }

        send(JSON.stringify(roomState));
      })
    );
  }

  static async startRoomPlayback({ roomId, userId }: RoomPlaybackInput) {
    if (!(await this.canControlRoomPlayback(roomId, userId))) {
      return null;
    }

    const playbackState = this.getPlaybackState(roomId);

    if (!playbackState.currentTrack) {
      playbackState.currentTrack = await this.consumeNextQueueTrack(roomId);
    }

    return this.buildRoomPlaybackResponse(roomId, userId);
  }

  static async playNextRoomTrack({ roomId, userId }: RoomPlaybackInput) {
    if (!(await this.canControlRoomPlayback(roomId, userId))) {
      return null;
    }

    const playbackState = this.getPlaybackState(roomId);
    const nextTrack = await this.consumeNextQueueTrack(roomId);

    if (nextTrack) {
      playbackState.currentTrack = nextTrack;
    }

    return this.buildRoomPlaybackResponse(roomId, userId);
  }
}
