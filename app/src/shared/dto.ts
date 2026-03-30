export type RoomSummary = {
  id: number;
  name: string;
  isPublic?: boolean;
  owner?: {
    id: number;
    name?: string | null;
    email?: string;
  };
};

export type OwnedRoomResponse = {
  roomId: number | null;
  name: string | null;
  queue: unknown[];
};
