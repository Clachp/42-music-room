export interface FriendshipUserSummary {
  id: string;
  name: string | null;
  email: string;
}

export interface FriendshipResponse {
  id: number;
  requesterId: string;
  addresseeId: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  createdAt: Date;
  updatedAt: Date;
  requester: FriendshipUserSummary;
  addressee: FriendshipUserSummary;
}
