export type ProfileFieldVisibility = "PUBLIC" | "FRIENDS_ONLY";

export interface ProfileRoomSummary {
  id: number;
  name: string;
}

export interface ProfilePlaylistSummary {
  id: number;
  name: string;
}

export interface ProfileFriendSummary {
  id: string;
  name: string | null;
}

export interface ProfileResponse {
  id: string;
  name: string | null;
  email: string;
  isSelf: boolean;
  isFriend: boolean;

  location: string | null;
  latitude: number | null;
  longitude: number | null;
  locationVisibility: ProfileFieldVisibility;

  musicPreferences: string[];
  musicPreferencesVisibility: ProfileFieldVisibility;

  room: ProfileRoomSummary | null;
  roomVisibility: ProfileFieldVisibility;

  playlists: ProfilePlaylistSummary[];
  playlistsVisibility: ProfileFieldVisibility;

  friends: ProfileFriendSummary[];
  friendsVisibility: ProfileFieldVisibility;
}
