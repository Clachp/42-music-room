import { prisma } from "@lib/prisma";
import { SpotifyService } from "@services/SpotifyService";
import { ForbiddenError, BadRequestError, NotFoundError } from "@lib/errors";
import type { DelegationStatus } from "../../prisma/generated/client.js";

type PlayerAction = "play" | "pause" | "next" | "addTrack" | "volume";
type PlayerActionPayload = {
  positionMs?: number;
  uris?: string[];
};

const COHOST_ACTIONS: PlayerAction[] = ["play", "pause", "next", "addTrack", "volume"];
const GUEST_ACTIONS: PlayerAction[] = ["addTrack"];

function canPerformAction(role: string, action: PlayerAction): boolean {
  if (role === "COHOST") return COHOST_ACTIONS.includes(action);
  if (role === "GUEST") return GUEST_ACTIONS.includes(action);
  return false;
}

type Subscriber = { send: (payload: string) => void };

const userSelect = {
  id: true,
  name: true,
  email: true,
} as const;

const roomSelect = {
  id: true,
  name: true,
} as const;

export class DelegationService {
  private static subscribers = new Map<number, Set<Subscriber>>();

  static subscribe(delegationId: number, sub: Subscriber) {
    if (!this.subscribers.has(delegationId)) {
      this.subscribers.set(delegationId, new Set());
    }
    this.subscribers.get(delegationId)!.add(sub);

    return () => {
      const subs = this.subscribers.get(delegationId);
      if (subs) {
        subs.delete(sub);
        if (subs.size === 0) this.subscribers.delete(delegationId);
      }
    };
  }

  private static broadcast(delegationId: number, payload: unknown) {
    const subs = this.subscribers.get(delegationId);
    if (!subs) return;
    const data = JSON.stringify(payload);
    for (const sub of subs) sub.send(data);
  }

  static async createDelegation(ownerId: string, delegateId: string, roomId: number, role: "COHOST" | "GUEST" = "GUEST") {
    if (ownerId === delegateId) {
      throw new BadRequestError("You cannot delegate to yourself");
    }

    const room = await prisma.room.findUnique({ where: { id: roomId } });
    if (!room || room.ownerId !== ownerId) {
      throw new NotFoundError("Room");
    }

    const existing = await prisma.delegation.findFirst({
      where: { roomId, delegateId, status: { in: ["PENDING", "ACCEPTED"] } },
    });
    if (existing) {
      throw new BadRequestError("This user already has an active delegation for this room");
    }

    const delegate = await prisma.user.findUnique({ where: { id: delegateId } });
    if (!delegate) {
      throw new NotFoundError("User");
    }

    return prisma.delegation.create({
      data: { ownerId, delegateId, roomId, role, status: "ACCEPTED", isInvited: true },
      include: {
        owner: { select: userSelect },
        delegate: { select: userSelect },
        room: { select: roomSelect },
      },
    });
  }

  static async joinPublicRoom(userId: string, roomId: number) {
    const room = await prisma.room.findUnique({ where: { id: roomId } });
    if (!room) {
      throw new NotFoundError("Room");
    }
    if (!room.isPublic) {
      throw new BadRequestError("This room is not public");
    }
    if (room.ownerId === userId) {
      return null;
    }

    const existing = await prisma.delegation.findFirst({
      where: { roomId, delegateId: userId, status: { in: ["PENDING", "ACCEPTED"] } },
      include: {
        owner: { select: userSelect },
        delegate: { select: userSelect },
        room: { select: roomSelect },
      },
    });
    if (existing) {
      return existing;
    }

    return prisma.delegation.create({
      data: { ownerId: room.ownerId, delegateId: userId, roomId, role: "GUEST", status: "ACCEPTED", isInvited: false },
      include: {
        owner: { select: userSelect },
        delegate: { select: userSelect },
        room: { select: roomSelect },
      },
    });
  }

  static async respondDelegation(delegateId: string, delegationId: number, accept: boolean) {
    const delegation = await prisma.delegation.findUnique({ where: { id: delegationId } });

    if (!delegation || delegation.delegateId !== delegateId) {
      throw new NotFoundError("Delegation");
    }
    if (delegation.status !== "PENDING") {
      throw new BadRequestError("Delegation already processed");
    }

    return prisma.delegation.update({
      where: { id: delegationId },
      data: { status: accept ? "ACCEPTED" : "REJECTED" },
      include: {
        owner: { select: userSelect },
        delegate: { select: userSelect },
        room: { select: roomSelect },
      },
    });
  }

  static async revokeDelegation(ownerId: string, delegationId: number) {
    const delegation = await prisma.delegation.findUnique({ where: { id: delegationId } });

    if (!delegation || delegation.ownerId !== ownerId) {
      throw new NotFoundError("Delegation");
    }
    if (delegation.status === "REVOKED") {
      throw new BadRequestError("Delegation already revoked");
    }

    return prisma.delegation.update({
      where: { id: delegationId },
      data: { status: "REVOKED" },
      include: {
        owner: { select: userSelect },
        delegate: { select: userSelect },
        room: { select: roomSelect },
      },
    });
  }

  static async getDelegations(
    userId: string,
    role: "owner" | "delegate" | "all" = "all",
    status?: DelegationStatus,
    roomId?: number
  ) {
    const where: Record<string, unknown> = {};

    if (role === "owner") where.ownerId = userId;
    else if (role === "delegate") where.delegateId = userId;
    else where.OR = [{ ownerId: userId }, { delegateId: userId }];

    if (status) where.status = status;
    if (roomId) where.roomId = roomId;

    return prisma.delegation.findMany({
      where,
      include: {
        owner: { select: userSelect },
        delegate: { select: userSelect },
        room: { select: roomSelect },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
  }

  static async getDelegation(userId: string, delegationId: number) {
    const delegation = await prisma.delegation.findUnique({
      where: { id: delegationId },
      include: {
        owner: { select: userSelect },
        delegate: { select: userSelect },
        room: { select: roomSelect },
      },
    });

    if (!delegation || (delegation.ownerId !== userId && delegation.delegateId !== userId)) {
      throw new NotFoundError("Delegation");
    }

    return delegation;
  }

  static async updateRole(ownerId: string, delegationId: number, role: "COHOST" | "GUEST") {
    const delegation = await prisma.delegation.findUnique({ where: { id: delegationId } });

    if (!delegation || delegation.ownerId !== ownerId) {
      throw new NotFoundError("Delegation");
    }
    if (delegation.status === "REVOKED" || delegation.status === "REJECTED") {
      throw new BadRequestError("Cannot update role on an inactive delegation");
    }

    return prisma.delegation.update({
      where: { id: delegationId },
      data: { role },
      include: {
        owner: { select: userSelect },
        delegate: { select: userSelect },
        room: { select: roomSelect },
      },
    });
  }

  static async getRoomMembers(userId: string, roomId: number) {
    const room = await prisma.room.findUnique({ where: { id: roomId } });
    const isOwner = room?.ownerId === userId;

    if (!isOwner) {
      const delegation = await prisma.delegation.findFirst({
        where: { roomId, delegateId: userId, status: { in: ["PENDING", "ACCEPTED"] } },
      });
      if (!delegation) throw new NotFoundError("Room");
    }

    return prisma.delegation.findMany({
      where: { roomId, status: { in: ["PENDING", "ACCEPTED"] } },
      include: {
        owner: { select: userSelect },
        delegate: { select: userSelect },
        room: { select: roomSelect },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
  }

  static async playerAction(
    delegateId: string,
    delegationId: number,
    action: PlayerAction,
    payload: PlayerActionPayload = {}
  ) {
    const delegation = await prisma.delegation.findUnique({
      where: { id: delegationId },
    });

    if (!delegation || delegation.delegateId !== delegateId) {
      throw new NotFoundError("Delegation");
    }
    if (delegation.status !== "ACCEPTED") {
      throw new BadRequestError("Delegation is not active");
    }

    if (!canPerformAction(delegation.role, action)) {
      throw new ForbiddenError(`Your role (${delegation.role}) does not allow action: ${action}`);
    }

    const context = { roomId: delegation.roomId, userId: delegation.ownerId };

    switch (action) {
      case "play":
        await SpotifyService.play({
          ...context,
          ...(typeof payload.positionMs === "number" ? { positionMs: payload.positionMs } : {}),
          ...(payload.uris ? { uris: payload.uris } : {})
        });
        break;
      case "pause":
        await SpotifyService.pause(context);
        break;
      case "next":
        await SpotifyService.next(context);
        break;
      case "addTrack":
      case "volume":
        break;
    }

    const playerState = await SpotifyService.getCurrentlyPlaying(context);
    this.broadcast(delegationId, { action, playerState });

    return playerState;
  }
}
