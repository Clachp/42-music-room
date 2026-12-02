export type PlaylistMemberRecord = {
  userId: string;
  role: "VIEWER" | "EDITOR";
};

export type PlaylistTrackRecord = {
  id: number;
  trackId: number;
  position: number;
  addedById: string;
};

export type PlaylistAggregate = {
  id: number;
  ownerId: string;
  visibility: "PUBLIC" | "PRIVATE";
  editPolicy: "EVERYONE" | "INVITED_ONLY";
  version: number;
  members: PlaylistMemberRecord[];
  tracks: PlaylistTrackRecord[];
};

export interface IPlaylistRepository {
  findById(playlistId: number): Promise<PlaylistAggregate | null>;
  updateTrackPosition(params: {
    playlistId: number;
    playlistTrackId: number;
    newPosition: number;
    expectedVersion: number;
    needsRebalance: boolean;
  }): Promise<{ newVersion: number }>;
}