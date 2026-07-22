import type { SpotifySession } from '@dto';

const SPOTIFY_SESSION_STORAGE_KEY = 'spotify_oauth_session';

const readStorageItem = (storage: Storage) => {
  try {
    return storage.getItem(SPOTIFY_SESSION_STORAGE_KEY);
  } catch (error) {
    console.error(error);
    return null;
  }
};

const removeStorageItem = (storage: Storage) => {
  try {
    storage.removeItem(SPOTIFY_SESSION_STORAGE_KEY);
  } catch (error) {
    console.error(error);
  }
};

const writeStorageItem = (storage: Storage, value: string) => {
  try {
    storage.setItem(SPOTIFY_SESSION_STORAGE_KEY, value);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
};

export const hasSpotifySessionExpired = (session: SpotifySession) =>
  !session.refreshToken && (!session.expiresAt || Date.now() >= session.expiresAt);

export const clearStoredSpotifySession = () => {
  removeStorageItem(window.localStorage);
  removeStorageItem(window.sessionStorage);
};

export const persistSpotifySession = (session: SpotifySession) => {
  const serializedSession = JSON.stringify(session);

  if (writeStorageItem(window.localStorage, serializedSession)) {
    removeStorageItem(window.sessionStorage);
    return;
  }

  writeStorageItem(window.sessionStorage, serializedSession);
};

export const readStoredSpotifySession = () => {
  const localSession = readStorageItem(window.localStorage);
  const legacySession = readStorageItem(window.sessionStorage);
  const rawSession = localSession ?? legacySession;

  if (!rawSession) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawSession) as SpotifySession;

    if (hasSpotifySessionExpired(parsed)) {
      clearStoredSpotifySession();
      return null;
    }

    if (!localSession && legacySession) {
      persistSpotifySession(parsed);
    }

    return parsed;
  } catch (error) {
    console.error(error);
    clearStoredSpotifySession();
    return null;
  }
};
