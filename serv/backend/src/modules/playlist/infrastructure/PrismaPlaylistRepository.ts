import { prisma } from "@lib/prisma";
import type { IPlaylistRepository, PlaylistAggregate, } from "../application/IPlaylistRepository";

export class PrismaPlaylistRepository implements IPlaylistRepository {

    async findById(playlistId: number): Promise<PlaylistAggregate | null> {
        const row = await prisma.playlist.findUnique({
            where: { id: playlistId },
            include: {
                members: { select: { userId: true, role: true } },
                tracks: {
                    select: { id: true, trackId: true, position: true, addedById: true },
                    orderBy: { position: "asc" },
                },
            },
        });

        if (!row) return null;

        return {
            id: row.id,
            ownerId: row.ownerId,
            visibility: row.visibility,
            editPolicy: row.editPolicy,
            version: row.version,
            members: row.members,
            tracks: row.tracks,
        };
    }

    async addTrack(params: {
        playlistId: number;
        trackId: number;
        addedById: string;
        position: number;
        expectedVersion: number;
    }): Promise<{ playlistTrackId: number; newVersion: number }> {
        return prisma.$transaction(async (tx) => {
            // Atomic optimistic lock check
            const updated = await tx.playlist.updateMany({
                where: { id: params.playlistId, version: params.expectedVersion },
                data: { version: { increment: 1 } },
            });

            if (updated.count === 0) {
                throw new Error("CONFLICT");
            }

            const created = await tx.playlistTrack.create({
                data: {
                    playlistId: params.playlistId,
                    trackId: params.trackId,
                    addedById: params.addedById,
                    position: params.position,
                },
            });

            return {
                playlistTrackId: created.id,
                newVersion: params.expectedVersion + 1,
            };
        });
    }

    async updateTrackPosition(params: {
        playlistId: number;
        playlistTrackId: number;
        newPosition: number;
        expectedVersion: number;
        needsRebalance: boolean;
    }): Promise<{ newVersion: number }> {
        return prisma.$transaction(async (tx) => {
            const updated = await tx.playlist.updateMany({
                where: { id: params.playlistId, version: params.expectedVersion },
                data: { version: { increment: 1 } },
            });

            if (updated.count === 0) {
                throw new Error("CONFLICT");
            }

            await tx.playlistTrack.update({
                where: { id: params.playlistTrackId },
                data: { position: params.newPosition },
            });

            // Rebalance fractional positions cleanly if gap became too narrow
            if (params.needsRebalance) {
                const allTracks = await tx.playlistTrack.findMany({
                    where: { playlistId: params.playlistId },
                    orderBy: { position: "asc" },
                    select: { id: true },
                });

                await Promise.all(
                    allTracks.map((track, index) =>
                        tx.playlistTrack.update({
                            where: { id: track.id },
                            data: { position: (index + 1) * 1000 },
                        })
                    )
                );
            }

            return { newVersion: params.expectedVersion + 1 };
        });
    }

    async removeTrack(params: {
        playlistId: number;
        playlistTrackId: number;
        expectedVersion: number;
    }): Promise<{ newVersion: number }> {
        return prisma.$transaction(async (tx) => {
            const updated = await tx.playlist.updateMany({
                where: { id: params.playlistId, version: params.expectedVersion },
                data: { version: { increment: 1 } },
            });

            if (updated.count === 0) {
                throw new Error("CONFLICT");
            }

            await tx.playlistTrack.delete({
                where: { id: params.playlistTrackId },
            });

            return { newVersion: params.expectedVersion + 1 };
        });
    }
}