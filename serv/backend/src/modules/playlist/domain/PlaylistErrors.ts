export type PlaylistErrorCode =
  | "PLAYLIST_NOT_FOUND"
  | "TRACK_NOT_FOUND"
  | "FORBIDDEN"
  | "CONFLICT"
  | "DUPLICATE_TRACK";

export class PlaylistDomainError extends Error {
  constructor(
    public readonly code: PlaylistErrorCode,
    message: string
  ) {
    super(message);
    this.name = "PlaylistDomainError";
  }
}