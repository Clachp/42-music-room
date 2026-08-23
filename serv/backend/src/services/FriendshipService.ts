import { prisma } from "@lib/prisma";
import { BadRequestError, NotFoundError } from "@lib/errors";

const userSelect = {
  id: true,
  name: true,
  email: true,
} as const;

type Subscriber = { send: (payload: string) => void };

export class FriendshipService {
  private static subscribers = new Map<string, Set<Subscriber>>();

  static subscribe(userId: string, sub: Subscriber) {
    if (!this.subscribers.has(userId)) {
      this.subscribers.set(userId, new Set());
    }
    this.subscribers.get(userId)!.add(sub);

    return () => {
      const subs = this.subscribers.get(userId);
      if (subs) {
        subs.delete(sub);
        if (subs.size === 0) this.subscribers.delete(userId);
      }
    };
  }

  private static broadcast(userId: string, payload: unknown) {
    const subs = this.subscribers.get(userId);
    if (!subs) return;
    const data = JSON.stringify(payload);
    for (const sub of subs) sub.send(data);
  }

  static async sendRequest(requesterId: string, addresseeId: string) {
    if (requesterId === addresseeId) {
      throw new BadRequestError("You cannot send a friend request to yourself");
    }

    const addressee = await prisma.user.findUnique({ where: { id: addresseeId } });
    if (!addressee) {
      throw new NotFoundError("User");
    }

    const [sameDirection, opposite] = await Promise.all([
      prisma.friendship.findUnique({
        where: { requesterId_addresseeId: { requesterId, addresseeId } },
      }),
      prisma.friendship.findUnique({
        where: { requesterId_addresseeId: { requesterId: addresseeId, addresseeId: requesterId } },
      }),
    ]);

    if (sameDirection && sameDirection.status !== "REJECTED") {
      throw new BadRequestError("A friend request already exists between these users");
    }
    if (opposite && opposite.status !== "REJECTED") {
      throw new BadRequestError("A friend request already exists between these users");
    }

    const friendship = sameDirection
      ? await prisma.friendship.update({
          where: { id: sameDirection.id },
          data: { status: "PENDING" },
          include: {
            requester: { select: userSelect },
            addressee: { select: userSelect },
          },
        })
      : await prisma.friendship.create({
          data: { requesterId, addresseeId, status: "PENDING" },
          include: {
            requester: { select: userSelect },
            addressee: { select: userSelect },
          },
        });

    this.broadcast(addresseeId, { type: "request", friendship });

    return friendship;
  }

  static async listFriendships(userId: string) {
    return prisma.friendship.findMany({
      where: {
        OR: [{ requesterId: userId }, { addresseeId: userId }],
        status: { in: ["PENDING", "ACCEPTED"] },
      },
      include: {
        requester: { select: userSelect },
        addressee: { select: userSelect },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
  }

  static async respondRequest(addresseeId: string, friendshipId: number, accept: boolean) {
    const friendship = await prisma.friendship.findUnique({ where: { id: friendshipId } });

    if (!friendship || friendship.addresseeId !== addresseeId) {
      throw new NotFoundError("Friend request");
    }
    if (friendship.status !== "PENDING") {
      throw new BadRequestError("Friend request already processed");
    }

    const updated = await prisma.friendship.update({
      where: { id: friendshipId },
      data: { status: accept ? "ACCEPTED" : "REJECTED" },
      include: {
        requester: { select: userSelect },
        addressee: { select: userSelect },
      },
    });

    this.broadcast(addresseeId, { type: "response", friendship: updated });
    this.broadcast(updated.requesterId, { type: "response", friendship: updated });

    return updated;
  }

  static async removeFriendship(userId: string, friendshipId: number) {
    const friendship = await prisma.friendship.findUnique({
      where: { id: friendshipId },
      include: {
        requester: { select: userSelect },
        addressee: { select: userSelect },
      },
    });

    if (!friendship || (friendship.requesterId !== userId && friendship.addresseeId !== userId)) {
      throw new NotFoundError("Friendship");
    }

    if (friendship.status !== "PENDING" && friendship.status !== "ACCEPTED") {
      throw new BadRequestError("Only pending or accepted friendships can be removed");
    }

    await prisma.friendship.delete({ where: { id: friendshipId } });

    const otherUserId = friendship.requesterId === userId ? friendship.addresseeId : friendship.requesterId;
    const payload = { type: "removed", friendship };

    this.broadcast(userId, payload);
    this.broadcast(otherUserId, payload);

    return friendship;
  }
}
