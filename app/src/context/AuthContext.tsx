import { createContext, useContext, useState, useEffect } from 'react';
import { useHistory } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { getMe, logoutUser } from '@services/Authentication.service';
import type { AuthUser } from '@dto';
import { persistAuthSession } from '@/shared/authSessionStorage';

type AuthContextType = {
  user: AuthUser | null;
  setUser: (user: AuthUser | null) => void;
  logout: () => Promise<void>;
  loading: boolean;
};

const AuthContext = createContext<AuthContextType | null>(null);

// Mirrors Header.tsx's parseSpotifySessionFromHash, but for the tokens
// buildGoogleSuccessRedirect embeds in the musicroom://oauth-callback hash.
function parseGoogleSessionFromHash(hash: string) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const expiresIn = Number(params.get('expires_in'));

  if (!accessToken || !refreshToken || !expiresIn) return null;

  return { accessToken, refreshToken, expiresAt: Date.now() + expiresIn * 1000 };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const history = useHistory();

  useEffect(() => {
    getMe()
    .then(data => setUser(data))
    .catch(() => {})
    .finally(() => setLoading(false))
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const listenerPromise = CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      const parsed = new URL(url);
      const googleResult = parsed.searchParams.get('google');
      if (!googleResult) return;

      if (googleResult === 'success') {
        const session = parseGoogleSessionFromHash(parsed.hash);
        if (!session) return;

        persistAuthSession(session);
        // Unlike the web flow (whose redirectTo *is* /home, so the page
        // reload lands there directly), the native deep link only carries
        // tokens - the SPA is still wherever it was (usually /login), so we
        // have to navigate there ourselves once the session is confirmed.
        getMe()
          .then(data => {
            setUser(data);
            if (data) history.replace('/home');
          })
          .catch(() => {});
      } else if (googleResult === 'error') {
        console.error(`Google sign-in failed: ${parsed.searchParams.get('reason') ?? 'unknown reason'}`);
      }
    });

    return () => { void listenerPromise.then((listener) => listener.remove()); };
  }, [history]);

  const logout = async () => {
    await logoutUser();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
