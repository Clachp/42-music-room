import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import type { SpotifySession } from '@dto';
import {
  clearStoredSpotifySession,
  hasSpotifySessionExpired,
  persistSpotifySession,
  readStoredSpotifySession
} from '@/shared/spotifySessionStorage';
import { parseSpotifySessionFromHash } from '@/shared/components/header/Header';

type SpotifySessionContextType = {
  spotifySession: SpotifySession | null;
  authError: string;
  setAuthError: (message: string) => void;
  connectSpotifySession: (session: SpotifySession) => void;
  disconnectSpotifySession: () => void;
};

const SpotifySessionContext = createContext<SpotifySessionContextType | null>(null);

export function SpotifySessionProvider({ children }: { children: React.ReactNode }) {
  const [spotifySession, setSpotifySession] = useState<SpotifySession | null>(() => readStoredSpotifySession());
  const [authError, setAuthError] = useState('');

  const connectSpotifySession = useCallback((session: SpotifySession) => {
    persistSpotifySession(session);
    setSpotifySession(session);
    setAuthError('');
  }, []);

  const disconnectSpotifySession = useCallback(() => {
    clearStoredSpotifySession();
    setSpotifySession(null);
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setSpotifySession((current) => {
        if (!current || !hasSpotifySessionExpired(current)) return current;
        clearStoredSpotifySession();
        setAuthError('Spotify session expired. Please reconnect.');
        return null;
      });
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const handleStorageChange = () => setSpotifySession(readStoredSpotifySession());
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const listenerPromise = CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      const parsed = new URL(url);
      const spotifyResult = parsed.searchParams.get('spotify');
      const reason = parsed.searchParams.get('reason');
      const nextSession = parseSpotifySessionFromHash(parsed.hash);

      if (spotifyResult === 'success' && nextSession) {
        connectSpotifySession(nextSession);
      } else if (spotifyResult === 'error') {
        disconnectSpotifySession();
        setAuthError(`Spotify connection failed${reason ? `: ${reason}` : '.'}`);
      }
    });

    return () => {
      void listenerPromise.then((listener) => listener.remove());
    };
  }, [connectSpotifySession, disconnectSpotifySession]);

  return (
    <SpotifySessionContext.Provider
      value={{ spotifySession, authError, setAuthError, connectSpotifySession, disconnectSpotifySession }}
    >
      {children}
    </SpotifySessionContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSpotifySession() {
  const context = useContext(SpotifySessionContext);
  if (!context) throw new Error('useSpotifySession must be used inside SpotifySessionProvider');
  return context;
}
