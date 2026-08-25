export type NativeAuthSession = {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
};

const AUTH_SESSION_STORAGE_KEY = 'native_auth_session';

const readStorageItem = (storage: Storage) => {
  try {
    return storage.getItem(AUTH_SESSION_STORAGE_KEY);
  } catch (error) {
    console.error(error);
    return null;
  }
};

const removeStorageItem = (storage: Storage) => {
  try {
    storage.removeItem(AUTH_SESSION_STORAGE_KEY);
  } catch (error) {
    console.error(error);
  }
};

const writeStorageItem = (storage: Storage, value: string) => {
  try {
    storage.setItem(AUTH_SESSION_STORAGE_KEY, value);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
};

export const clearStoredAuthSession = () => {
  removeStorageItem(window.localStorage);
  removeStorageItem(window.sessionStorage);
};

export const persistAuthSession = (session: NativeAuthSession) => {
  const serializedSession = JSON.stringify(session);

  if (writeStorageItem(window.localStorage, serializedSession)) {
    removeStorageItem(window.sessionStorage);
    return;
  }

  writeStorageItem(window.sessionStorage, serializedSession);
};

export const readStoredAuthSession = (): NativeAuthSession | null => {
  const rawSession = readStorageItem(window.localStorage) ?? readStorageItem(window.sessionStorage);
  if (!rawSession) return null;

  try {
    return JSON.parse(rawSession) as NativeAuthSession;
  } catch (error) {
    console.error(error);
    clearStoredAuthSession();
    return null;
  }
};

export const updateStoredAccessToken = (accessToken: string, expiresIn: number) => {
  const current = readStoredAuthSession();
  if (!current) return;

  persistAuthSession({ ...current, accessToken, expiresAt: Date.now() + expiresIn * 1000 });
};
