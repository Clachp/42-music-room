import { ZodError } from "zod";
import { json } from "@lib/response";
import { PlaylistDomainError } from "../modules/playlist/domain/PlaylistErrors";

export class ApiError extends Error {
  constructor(
    public message: string,
    public statusCode: number,
    public code: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class NotFoundError extends ApiError {
  constructor(resource: string) {
    super(`${resource} not found`, 404, "NOT_FOUND");
    this.name = "NotFoundError";
  }
}

export class ValidationError extends ApiError {
  constructor(message: string) {
    super(message, 400, "VALIDATION_ERROR");
    this.name = "ValidationError";
  }
}

export class AuthenticationError extends ApiError {
  constructor(message: string = "Authentication required") {
    super(message, 401, "AUTHENTICATION_ERROR");
    this.name = "AuthenticationError";
  }
}

export class ForbiddenError extends ApiError {
  constructor(message: string = "Access denied") {
    super(message, 403, "FORBIDDEN");
    this.name = "ForbiddenError";
  }
}

export class ConflictError extends ApiError {
  constructor(message: string = "Resource version conflict", code: string = "CONFLICT") {
    super(message, 409, code);
    this.name = "ConflictError";
  }
}

export class BadRequestError extends ApiError {
  constructor(message: string = "Bad request") {
    super(message, 400, "BAD_REQUEST");
    this.name = "BadRequestError";
  }
}

export class InternalServerError extends ApiError {
  constructor(message: string = "Internal Server Error") {
    super(message, 500, "INTERNAL_SERVER_ERROR");
    this.name = "InternalServerError";
  }
}

export class SpotifyNotConnectedError extends ApiError {
  constructor(message: string = "Spotify is not connected for this user!") {
    super(message, 409, "SPOTIFY_NOT_CONNECTED");
    this.name = "SpotifyNotConnectedError";
  }
}

const mapPlaylistDomainError = (err: PlaylistDomainError): ApiError => {
  switch (err.code) {
    case "PLAYLIST_NOT_FOUND":
    case "TRACK_NOT_FOUND":
      return new NotFoundError(err.code === "PLAYLIST_NOT_FOUND" ? "Playlist" : "Track");
    case "FORBIDDEN":
      return new ForbiddenError(err.message);
    case "CONFLICT":
    case "DUPLICATE_TRACK":
      return new ConflictError(err.message, err.code);
  }
};

export const handleError = (err: unknown): Response => {
  if (err instanceof PlaylistDomainError) {
    const apiErr = mapPlaylistDomainError(err);
    return json({ error: apiErr.message, code: apiErr.code }, apiErr.statusCode);
  }

  if (err instanceof ZodError) {
    return json(
      {
        error: "Validation failed",
        code: "VALIDATION_ERROR",
        details: err.flatten().fieldErrors,
      },
      400
    );
  }

  if (err instanceof ApiError) {
    return json({ error: err.message, code: err.code }, err.statusCode);
  }

  console.error(err);
  return json({ error: "Internal Server Error", code: "INTERNAL_SERVER_ERROR" }, 500);
};