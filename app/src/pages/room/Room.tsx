import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardSubtitle,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonSpinner,
  IonText
} from '@ionic/react';
import { arrowDownOutline, arrowUpOutline, addOutline } from 'ionicons/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardSubtitle,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonSpinner,
  IonText
} from '@ionic/react';
import { arrowDownOutline, arrowUpOutline, addOutline } from 'ionicons/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import './Room.css';
import Header from '../../shared/components/header/Header';
import {
  OwnedRoomResponse,
  RoomPlaybackResponse,
  QueueVoteRequest,
  QueueVoteStatus,
  RoomQueueItem,
  SpotifySession
} from '@dto';
import PlayerController from '@components/player-controller/PlayerController';
import SongSearch from '@components/song-search/SongSearch';

const API_BASE_URL = 'http://localhost:4000';
const SPOTIFY_SESSION_STORAGE_KEY = 'spotify_oauth_session';
const USER_ID = "2093e622-2789-4832-8611-65cf4850d26e";

type SpotifyTrackArtist = {
  name: string;
};

type SpotifyTrackImage = {
  url: string;
};

type SpotifyTrackItem = {
  album: {
    duration_ms?: number;
    images: SpotifyTrackImage[];
    name: string;
  };
  artists: SpotifyTrackArtist[];
  duration_ms?: number;
  external_urls?: {
    spotify?: string;
  };
  name: string;
  uri: string;
};

type CurrentlyPlayingResponse = {
  is_playing?: boolean;
  item: SpotifyTrackItem | null;
  progress_ms?: number;
};

const hasSpotifySessionExpired = (session: SpotifySession) =>
  !session.expiresAt || Date.now() >= session.expiresAt;
const PLAYBACK_REFRESH_BUFFER_MS = 1500;

const spotifyTrackPathToUri = (path: string) => {
  if (path.startsWith('spotify:track:')) {
    return path;
  }

  try {
    const url = new URL(path);
    const trackMatch = url.pathname.match(/^\/track\/([A-Za-z0-9]+)$/);

    if (!trackMatch) {
      return null;
    }

    return `spotify:track:${trackMatch[1]}`;
  } catch {
    return null;
  }
};

const getVoteButtonColor = (
  userVote: QueueVoteStatus | null,
  voteStatus: QueueVoteStatus
) => {
  if (userVote !== voteStatus) {
    return 'medium';
  }

  return voteStatus === 'upvote' ? 'success' : 'danger';
};

const readStoredSpotifySession = () => {
  const rawSession = window.sessionStorage.getItem(SPOTIFY_SESSION_STORAGE_KEY);

  if (!rawSession) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawSession) as SpotifySession;

    if (hasSpotifySessionExpired(parsed)) {
      window.sessionStorage.removeItem(SPOTIFY_SESSION_STORAGE_KEY);
      return null;
    }

    return parsed;
  } catch (error) {
    console.error(error);
    window.sessionStorage.removeItem(SPOTIFY_SESSION_STORAGE_KEY);
    return null;
  }
};

const Room: React.FC = () => {
  const [currentlyPlaying, setCurrentlyPlaying] = useState<SpotifyTrackItem | null>(null);
  const [currentTrackProgressMs, setCurrentTrackProgressMs] = useState(0);
  const [isCurrentTrackPlaying, setIsCurrentTrackPlaying] = useState(false);
  const [hasLoadedSpotifyPlayback, setHasLoadedSpotifyPlayback] = useState(false);
  const [isTrackLoading, setIsTrackLoading] = useState(true);
  const [trackError, setTrackError] = useState('');
  const [queueTracks, setQueueTracks] = useState<RoomQueueItem[]>([]);
  const [isQueueLoading, setIsQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState('');
  const [roomPlayback, setRoomPlayback] = useState<RoomPlaybackResponse | null>(null);
  const [isRoomOwner, setIsRoomOwner] = useState(false);
  const [isRoomDetailsLoading, setIsRoomDetailsLoading] = useState(true);
  const [roomDetailsError, setRoomDetailsError] = useState('');
  const [isSongSearchOpen, setIsSongSearchOpen] = useState(false);
  const [isVotingQueueItemId, setIsVotingQueueItemId] = useState<number | null>(null);
  const [activePlayerAction, setActivePlayerAction] = useState<'next' | 'pause' | 'play' | null>(
    null
  );

  const { roomId: roomIdParam } = useParams<{ roomId?: string }>();
  const roomId = Number(roomIdParam);
  const spotifySession = readStoredSpotifySession();
  const lastSyncedPlaybackSignature = useRef('');
  const pendingPlaybackSignature = useRef('');
  const playbackSyncTimeoutRef = useRef<number | null>(null);
  const playbackRefreshTimeoutRef = useRef<number | null>(null);

  const clearPlaybackTimers = () => {
    if (playbackSyncTimeoutRef.current !== null) {
      window.clearTimeout(playbackSyncTimeoutRef.current);
      playbackSyncTimeoutRef.current = null;
    }

    if (playbackRefreshTimeoutRef.current !== null) {
      window.clearTimeout(playbackRefreshTimeoutRef.current);
      playbackRefreshTimeoutRef.current = null;
    }
  };

  const fetchRoomDetails = useCallback(async () => {
    if (!roomId) {
      setIsRoomOwner(false);
      setRoomDetailsError('Open a room from the room list to load its details.');
      setIsRoomDetailsLoading(false);
      return;
    }

    setIsRoomDetailsLoading(true);
    setRoomDetailsError('');

    try {
      const response = await fetch(`${API_BASE_URL}/room?roomId=${roomId}&userId=${USER_ID}`);

      if (!response.ok) {
        throw new Error('Unable to load the room details.');
      }

      const payload: OwnedRoomResponse = await response.json();
      setIsRoomOwner(payload.ownerId === USER_ID);
    } catch (error) {
      console.error(error);
      setIsRoomOwner(false);
      setRoomDetailsError(
        error instanceof Error ? error.message : 'Unable to load the room details.'
      );
    } finally {
      setIsRoomDetailsLoading(false);
    }
  }, [roomId]);

  const fetchRoomQueue = useCallback(async () => {
    if (!roomId) {
      setQueueTracks([]);
      setQueueError('Open a room from the room list to load its queue.');
      setIsQueueLoading(false);
      return;
    }

    setIsQueueLoading(true);
    setQueueError('');

    try {
      const response = await fetch(`${API_BASE_URL}/queue?roomId=${roomId}&userId=${USER_ID}`);

      if (!response.ok) {
        throw new Error('Unable to load the room queue.');
      }

      const payload: RoomQueueItem[] = await response.json();
      setQueueTracks(payload);
    } catch (error) {
      console.error(error);
      setQueueTracks([]);
      setQueueError(error instanceof Error ? error.message : 'Unable to load the room queue.');
    } finally {
      setIsQueueLoading(false);
    }
  }, [roomId]);

  const fetchRoomPlayback = useCallback(async () => {
    if (!roomId) {
      setRoomPlayback(null);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/playback?roomId=${roomId}&userId=${USER_ID}`);

      if (!response.ok) {
        throw new Error('Unable to load the room playback state.');
      }

      const payload: RoomPlaybackResponse = await response.json();
      setRoomPlayback(payload);
    } catch (error) {
      console.error(error);
      setRoomPlayback(null);
      setTrackError(
        error instanceof Error ? error.message : 'Unable to load the room playback state.'
      );
    }
  }, [roomId]);

  const fetchSpotifyPlayback = async () => {
    setIsTrackLoading(true);
    setTrackError('');

    const session = readStoredSpotifySession();

    if (!session) {
      setCurrentlyPlaying(null);
      setCurrentTrackProgressMs(0);
      setIsCurrentTrackPlaying(false);
      setTrackError('Connect your Spotify account to view the current track.');
      setHasLoadedSpotifyPlayback(true);
      setIsTrackLoading(false);
      return;
    }

    try {
      const currentlyPlayingResponse = await fetch(
        'https://api.spotify.com/v1/me/player/currently-playing',
        {
          headers: {
            Authorization: `${session.tokenType} ${session.accessToken}`
          }
        }
      );

      if (currentlyPlayingResponse.status === 204) {
        setCurrentlyPlaying(null);
        setCurrentTrackProgressMs(0);
        setIsCurrentTrackPlaying(false);
      } else if (currentlyPlayingResponse.status === 401) {
        throw new Error('Spotify session expired. Please reconnect your account.');
      } else {
        if (!currentlyPlayingResponse.ok) {
          throw new Error('Unable to load the current Spotify track.');
        }

        const currentlyPlayingPayload: CurrentlyPlayingResponse =
          await currentlyPlayingResponse.json();
        setCurrentlyPlaying(currentlyPlayingPayload.item);
        setCurrentTrackProgressMs(currentlyPlayingPayload.progress_ms ?? 0);
        setIsCurrentTrackPlaying(Boolean(currentlyPlayingPayload.is_playing));
      }
    } catch (error) {
      console.error(error);
      setCurrentlyPlaying(null);
      setCurrentTrackProgressMs(0);
      setIsCurrentTrackPlaying(false);
      setTrackError(
        error instanceof Error ? error.message : 'Unable to load Spotify playback details.'
      );
    } finally {
      setHasLoadedSpotifyPlayback(true);
      setIsTrackLoading(false);
    }
  };

  useEffect(() => {
    void fetchSpotifyPlayback();
    return () => {
      clearPlaybackTimers();
    };
  }, []);

  useEffect(() => {
    void fetchRoomDetails();
  }, [fetchRoomDetails]);

  useEffect(() => {
    void fetchRoomQueue();
    void fetchRoomPlayback();
  }, [fetchRoomPlayback, fetchRoomQueue]);

  useEffect(() => {
    const syncBackendQueueToSpotify = async () => {
      if (!spotifySession || hasSpotifySessionExpired(spotifySession) || !hasLoadedSpotifyPlayback) {
        return;
      }

      if (!roomPlayback?.hasCustomQueue) {
        clearPlaybackTimers();
        pendingPlaybackSignature.current = '';
        lastSyncedPlaybackSignature.current = '';
        return;
      }

      if (!roomPlayback.currentTrack) {
        pendingPlaybackSignature.current = '';
        return;
      }

      const nextPlaybackUris = [
        roomPlayback.currentTrack?.path ?? null,
        ...roomPlayback.upcomingTracks.map((track) => track.path)
      ]
        .filter((path): path is string => Boolean(path))
        .map((path) => spotifyTrackPathToUri(path))
        .filter((uri): uri is string => Boolean(uri));
      const desiredCurrentTrackUri = nextPlaybackUris[0];

      if (nextPlaybackUris.length === 0) {
        clearPlaybackTimers();
        pendingPlaybackSignature.current = '';
        lastSyncedPlaybackSignature.current = '';
        return;
      }

      if (desiredCurrentTrackUri && currentlyPlaying?.uri === desiredCurrentTrackUri) {
        lastSyncedPlaybackSignature.current = nextPlaybackUris.join('|');
        pendingPlaybackSignature.current = '';
        return;
      }

      const nextSignature = nextPlaybackUris.join('|');

      if (nextSignature === lastSyncedPlaybackSignature.current) {
        return;
      }

      const syncPlayback = async () => {
        try {
          const response = await fetch('https://api.spotify.com/v1/me/player/play', {
            method: 'PUT',
            headers: {
              Authorization: `${spotifySession.tokenType} ${spotifySession.accessToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              uris: nextPlaybackUris,
              position_ms: 0
            })
          });

          if (response.status === 401) {
            throw new Error('Spotify session expired. Please reconnect your account.');
          }

          if (!response.ok) {
            throw new Error('Unable to sync the room queue to Spotify playback.');
          }

          lastSyncedPlaybackSignature.current = nextSignature;
          pendingPlaybackSignature.current = '';
          setTrackError('');

          playbackRefreshTimeoutRef.current = window.setTimeout(() => {
            void fetchSpotifyPlayback();
          }, PLAYBACK_REFRESH_BUFFER_MS);
        } catch (error) {
          console.error(error);
          pendingPlaybackSignature.current = '';
          setTrackError(
            error instanceof Error ? error.message : 'Unable to sync the room queue to Spotify.'
          );
        } finally {
          playbackSyncTimeoutRef.current = null;
        }
      };

      clearPlaybackTimers();

      pendingPlaybackSignature.current = nextSignature;
      await syncPlayback();
    };

    void syncBackendQueueToSpotify();
  }, [
    hasLoadedSpotifyPlayback,
    currentlyPlaying?.uri,
    roomPlayback,
    spotifySession
  ]);

  useEffect(() => {
    if (!spotifySession || hasSpotifySessionExpired(spotifySession) || !hasLoadedSpotifyPlayback) {
      return;
    }

    if (!currentlyPlaying?.uri) {
      return;
    }

    if (pendingPlaybackSignature.current) {
      return;
    }

    const currentTrackDurationMs =
      currentlyPlaying.duration_ms ?? currentlyPlaying.album.duration_ms ?? 0;

    if (currentTrackDurationMs <= currentTrackProgressMs) {
      void fetchSpotifyPlayback();
      return;
    }

    playbackRefreshTimeoutRef.current = window.setTimeout(() => {
      void fetchSpotifyPlayback();
    }, Math.max(currentTrackDurationMs - currentTrackProgressMs + PLAYBACK_REFRESH_BUFFER_MS, 0));

    return () => {
      if (playbackRefreshTimeoutRef.current !== null) {
        window.clearTimeout(playbackRefreshTimeoutRef.current);
        playbackRefreshTimeoutRef.current = null;
      }
    };
  }, [
    currentTrackProgressMs,
    currentlyPlaying?.album.duration_ms,
    currentlyPlaying?.duration_ms,
    currentlyPlaying?.uri,
    hasLoadedSpotifyPlayback,
    spotifySession
  ]);

  const voteOnQueueItem = async (
    queueItemId: number,
    voteStatus: QueueVoteRequest['voteStatus']
  ) => {
    setIsVotingQueueItemId(queueItemId);

    try {
      const response = await fetch(`${API_BASE_URL}/vote`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          queueItemId,
          userId: USER_ID,
          voteStatus
        } satisfies QueueVoteRequest)
      });

      if (!response.ok) {
        throw new Error('Unable to update the vote.');
      }

      const payload: RoomQueueItem[] = await response.json();
      setQueueTracks(payload);
      setQueueError('');
    } catch (error) {
      console.error(error);
      setQueueError(error instanceof Error ? error.message : 'Unable to update the vote.');
    } finally {
      setIsVotingQueueItemId(null);
    }
  };

  const syncBackendPlaybackToSpotify = async (playback: RoomPlaybackResponse | null) => {
    const session = readStoredSpotifySession();

    if (!session) {
      setTrackError('Connect your Spotify account to control Spotify playback.');
      return;
    }

    if (!playback?.hasCustomQueue) {
      return;
    }

    const uris = [
      playback.currentTrack?.path ?? null,
      ...playback.upcomingTracks.map((track) => track.path)
    ]
      .filter((path): path is string => Boolean(path))
      .map((path) => spotifyTrackPathToUri(path))
      .filter((uri): uri is string => Boolean(uri));

    if (uris.length === 0) {
      return;
    }

    const playbackSignature = uris.join('|');

    const desiredCurrentTrackUri = uris[0];
    const shouldPreserveProgress = Boolean(
      desiredCurrentTrackUri && desiredCurrentTrackUri === currentlyPlaying?.uri
    );

    clearPlaybackTimers();
    pendingPlaybackSignature.current = playbackSignature;

    try {
      const response = await fetch('https://api.spotify.com/v1/me/player/play', {
        method: 'PUT',
        headers: {
          Authorization: `${session.tokenType} ${session.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          uris,
          position_ms: shouldPreserveProgress ? currentTrackProgressMs : 0
        })
      });

      if (response.status === 401) {
        throw new Error('Spotify session expired. Please reconnect your account.');
      }

      if (!response.ok) {
        throw new Error('Unable to sync room playback to Spotify.');
      }

      setIsCurrentTrackPlaying(true);
      setTrackError('');
      lastSyncedPlaybackSignature.current = playbackSignature;

      window.setTimeout(() => {
        void fetchSpotifyPlayback();
      }, PLAYBACK_REFRESH_BUFFER_MS);
    } finally {
      pendingPlaybackSignature.current = '';
    }
  };

  const callRoomPlaybackEndpoint = async (
    action: 'next' | 'play',
    endpoint: 'next' | 'play'
  ) => {
    setActivePlayerAction(action);
    setTrackError('');

    try {
      const response = await fetch(`${API_BASE_URL}/playback/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          roomId,
          userId: USER_ID
        })
      });

      if (!response.ok) {
        throw new Error('Unable to update the room playback state.');
      }

      const payload: RoomPlaybackResponse = await response.json();
      setRoomPlayback(payload);
      await fetchRoomQueue();
      await syncBackendPlaybackToSpotify(payload);
    } catch (error) {
      console.error(error);
      setTrackError(error instanceof Error ? error.message : 'Unable to update room playback.');
    } finally {
      setActivePlayerAction(null);
    }
  };

  const callSpotifyPlayerEndpoint = async (
    action: 'pause' | 'play',
    endpoint: string,
    method: 'POST' | 'PUT'
  ) => {
    const session = readStoredSpotifySession();

    if (!session) {
      setTrackError('Connect your Spotify account to control Spotify playback.');
      return;
    }

    setActivePlayerAction(action);
    setTrackError('');

    try {
      const response = await fetch(`https://api.spotify.com/v1/me/player/${endpoint}`, {
        method,
        headers: {
          Authorization: `${session.tokenType} ${session.accessToken}`
        }
      });

      if (response.status === 401) {
        throw new Error('Spotify session expired. Please reconnect your account.');
      }

      if (!response.ok) {
        throw new Error('Unable to update Spotify playback.');
      }

      if (action === 'pause') {
        setIsCurrentTrackPlaying(false);
      }

      if (action === 'play') {
        setIsCurrentTrackPlaying(true);
      }

      window.setTimeout(() => {
        void fetchSpotifyPlayback();
      }, PLAYBACK_REFRESH_BUFFER_MS);
    } catch (error) {
      console.error(error);
      setTrackError(error instanceof Error ? error.message : 'Unable to update Spotify playback.');
    } finally {
      setActivePlayerAction(null);
    }
  };

  const artistNames = currentlyPlaying?.artists.map((artist) => artist.name).join(', ');
  const coverArtUrl = currentlyPlaying?.album.images[0]?.url;
  const trackUrl = currentlyPlaying?.external_urls?.spotify;
  const hasQueuedTracks = queueTracks.length > 0;
  const nextTrackLabel = queueTracks[0]
    ? `${queueTracks[0].track.name} - ${queueTracks[0].track.artist}`
    : 'No queued track found.';
  const [currentlyPlaying, setCurrentlyPlaying] = useState<SpotifyTrackItem | null>(null);
  const [currentTrackProgressMs, setCurrentTrackProgressMs] = useState(0);
  const [isCurrentTrackPlaying, setIsCurrentTrackPlaying] = useState(false);
  const [hasLoadedSpotifyPlayback, setHasLoadedSpotifyPlayback] = useState(false);
  const [isTrackLoading, setIsTrackLoading] = useState(true);
  const [trackError, setTrackError] = useState('');
  const [queueTracks, setQueueTracks] = useState<RoomQueueItem[]>([]);
  const [isQueueLoading, setIsQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState('');
  const [roomPlayback, setRoomPlayback] = useState<RoomPlaybackResponse | null>(null);
  const [isRoomOwner, setIsRoomOwner] = useState(false);
  const [isRoomDetailsLoading, setIsRoomDetailsLoading] = useState(true);
  const [roomDetailsError, setRoomDetailsError] = useState('');
  const [isSongSearchOpen, setIsSongSearchOpen] = useState(false);
  const [isVotingQueueItemId, setIsVotingQueueItemId] = useState<number | null>(null);
  const [activePlayerAction, setActivePlayerAction] = useState<'next' | 'pause' | 'play' | null>(
    null
  );

  const { roomId: roomIdParam } = useParams<{ roomId?: string }>();
  const roomId = Number(roomIdParam);
  const spotifySession = readStoredSpotifySession();
  const lastSyncedPlaybackSignature = useRef('');
  const pendingPlaybackSignature = useRef('');
  const playbackSyncTimeoutRef = useRef<number | null>(null);
  const playbackRefreshTimeoutRef = useRef<number | null>(null);

  const clearPlaybackTimers = () => {
    if (playbackSyncTimeoutRef.current !== null) {
      window.clearTimeout(playbackSyncTimeoutRef.current);
      playbackSyncTimeoutRef.current = null;
    }

    if (playbackRefreshTimeoutRef.current !== null) {
      window.clearTimeout(playbackRefreshTimeoutRef.current);
      playbackRefreshTimeoutRef.current = null;
    }
  };

  const fetchRoomDetails = useCallback(async () => {
    if (!roomId) {
      setIsRoomOwner(false);
      setRoomDetailsError('Open a room from the room list to load its details.');
      setIsRoomDetailsLoading(false);
      return;
    }

    setIsRoomDetailsLoading(true);
    setRoomDetailsError('');

    try {
      const response = await fetch(`${API_BASE_URL}/room?roomId=${roomId}&userId=${USER_ID}`);

      if (!response.ok) {
        throw new Error('Unable to load the room details.');
      }

      const payload: OwnedRoomResponse = await response.json();
      setIsRoomOwner(payload.ownerId === USER_ID);
    } catch (error) {
      console.error(error);
      setIsRoomOwner(false);
      setRoomDetailsError(
        error instanceof Error ? error.message : 'Unable to load the room details.'
      );
    } finally {
      setIsRoomDetailsLoading(false);
    }
  }, [roomId]);

  const fetchRoomQueue = useCallback(async () => {
    if (!roomId) {
      setQueueTracks([]);
      setQueueError('Open a room from the room list to load its queue.');
      setIsQueueLoading(false);
      return;
    }

    setIsQueueLoading(true);
    setQueueError('');

    try {
      const response = await fetch(`${API_BASE_URL}/queue?roomId=${roomId}&userId=${USER_ID}`);

      if (!response.ok) {
        throw new Error('Unable to load the room queue.');
      }

      const payload: RoomQueueItem[] = await response.json();
      setQueueTracks(payload);
    } catch (error) {
      console.error(error);
      setQueueTracks([]);
      setQueueError(error instanceof Error ? error.message : 'Unable to load the room queue.');
    } finally {
      setIsQueueLoading(false);
    }
  }, [roomId]);

  const fetchRoomPlayback = useCallback(async () => {
    if (!roomId) {
      setRoomPlayback(null);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/playback?roomId=${roomId}&userId=${USER_ID}`);

      if (!response.ok) {
        throw new Error('Unable to load the room playback state.');
      }

      const payload: RoomPlaybackResponse = await response.json();
      setRoomPlayback(payload);
    } catch (error) {
      console.error(error);
      setRoomPlayback(null);
      setTrackError(
        error instanceof Error ? error.message : 'Unable to load the room playback state.'
      );
    }
  }, [roomId]);

  const fetchSpotifyPlayback = async () => {
    setIsTrackLoading(true);
    setTrackError('');

    const session = readStoredSpotifySession();

    if (!session) {
      setCurrentlyPlaying(null);
      setCurrentTrackProgressMs(0);
      setIsCurrentTrackPlaying(false);
      setTrackError('Connect your Spotify account to view the current track.');
      setHasLoadedSpotifyPlayback(true);
      setIsTrackLoading(false);
      return;
    }

    try {
      const currentlyPlayingResponse = await fetch(
        'https://api.spotify.com/v1/me/player/currently-playing',
        {
          headers: {
            Authorization: `${session.tokenType} ${session.accessToken}`
          }
        }
      );

      if (currentlyPlayingResponse.status === 204) {
        setCurrentlyPlaying(null);
        setCurrentTrackProgressMs(0);
        setIsCurrentTrackPlaying(false);
      } else if (currentlyPlayingResponse.status === 401) {
        throw new Error('Spotify session expired. Please reconnect your account.');
      } else {
        if (!currentlyPlayingResponse.ok) {
          throw new Error('Unable to load the current Spotify track.');
        }

        const currentlyPlayingPayload: CurrentlyPlayingResponse =
          await currentlyPlayingResponse.json();
        setCurrentlyPlaying(currentlyPlayingPayload.item);
        setCurrentTrackProgressMs(currentlyPlayingPayload.progress_ms ?? 0);
        setIsCurrentTrackPlaying(Boolean(currentlyPlayingPayload.is_playing));
      }
    } catch (error) {
      console.error(error);
      setCurrentlyPlaying(null);
      setCurrentTrackProgressMs(0);
      setIsCurrentTrackPlaying(false);
      setTrackError(
        error instanceof Error ? error.message : 'Unable to load Spotify playback details.'
      );
    } finally {
      setHasLoadedSpotifyPlayback(true);
      setIsTrackLoading(false);
    }
  };

  useEffect(() => {
    void fetchSpotifyPlayback();
    return () => {
      clearPlaybackTimers();
    };
  }, []);

  useEffect(() => {
    void fetchRoomDetails();
  }, [fetchRoomDetails]);

  useEffect(() => {
    void fetchRoomQueue();
    void fetchRoomPlayback();
  }, [fetchRoomPlayback, fetchRoomQueue]);

  useEffect(() => {
    const syncBackendQueueToSpotify = async () => {
      if (!spotifySession || hasSpotifySessionExpired(spotifySession) || !hasLoadedSpotifyPlayback) {
        return;
      }

      if (!roomPlayback?.hasCustomQueue) {
        clearPlaybackTimers();
        pendingPlaybackSignature.current = '';
        lastSyncedPlaybackSignature.current = '';
        return;
      }

      if (!roomPlayback.currentTrack) {
        pendingPlaybackSignature.current = '';
        return;
      }

      const nextPlaybackUris = [
        roomPlayback.currentTrack?.path ?? null,
        ...roomPlayback.upcomingTracks.map((track) => track.path)
      ]
        .filter((path): path is string => Boolean(path))
        .map((path) => spotifyTrackPathToUri(path))
        .filter((uri): uri is string => Boolean(uri));
      const desiredCurrentTrackUri = nextPlaybackUris[0];

      if (nextPlaybackUris.length === 0) {
        clearPlaybackTimers();
        pendingPlaybackSignature.current = '';
        lastSyncedPlaybackSignature.current = '';
        return;
      }

      if (desiredCurrentTrackUri && currentlyPlaying?.uri === desiredCurrentTrackUri) {
        lastSyncedPlaybackSignature.current = nextPlaybackUris.join('|');
        pendingPlaybackSignature.current = '';
        return;
      }

      const nextSignature = nextPlaybackUris.join('|');

      if (nextSignature === lastSyncedPlaybackSignature.current) {
        return;
      }

      const syncPlayback = async () => {
        try {
          const response = await fetch('https://api.spotify.com/v1/me/player/play', {
            method: 'PUT',
            headers: {
              Authorization: `${spotifySession.tokenType} ${spotifySession.accessToken}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              uris: nextPlaybackUris,
              position_ms: 0
            })
          });

          if (response.status === 401) {
            throw new Error('Spotify session expired. Please reconnect your account.');
          }

          if (!response.ok) {
            throw new Error('Unable to sync the room queue to Spotify playback.');
          }

          lastSyncedPlaybackSignature.current = nextSignature;
          pendingPlaybackSignature.current = '';
          setTrackError('');

          playbackRefreshTimeoutRef.current = window.setTimeout(() => {
            void fetchSpotifyPlayback();
          }, PLAYBACK_REFRESH_BUFFER_MS);
        } catch (error) {
          console.error(error);
          pendingPlaybackSignature.current = '';
          setTrackError(
            error instanceof Error ? error.message : 'Unable to sync the room queue to Spotify.'
          );
        } finally {
          playbackSyncTimeoutRef.current = null;
        }
      };

      clearPlaybackTimers();

      pendingPlaybackSignature.current = nextSignature;
      await syncPlayback();
    };

    void syncBackendQueueToSpotify();
  }, [
    hasLoadedSpotifyPlayback,
    currentlyPlaying?.uri,
    roomPlayback,
    spotifySession
  ]);

  useEffect(() => {
    if (!spotifySession || hasSpotifySessionExpired(spotifySession) || !hasLoadedSpotifyPlayback) {
      return;
    }

    if (!currentlyPlaying?.uri) {
      return;
    }

    if (pendingPlaybackSignature.current) {
      return;
    }

    const currentTrackDurationMs =
      currentlyPlaying.duration_ms ?? currentlyPlaying.album.duration_ms ?? 0;

    if (currentTrackDurationMs <= currentTrackProgressMs) {
      void fetchSpotifyPlayback();
      return;
    }

    playbackRefreshTimeoutRef.current = window.setTimeout(() => {
      void fetchSpotifyPlayback();
    }, Math.max(currentTrackDurationMs - currentTrackProgressMs + PLAYBACK_REFRESH_BUFFER_MS, 0));

    return () => {
      if (playbackRefreshTimeoutRef.current !== null) {
        window.clearTimeout(playbackRefreshTimeoutRef.current);
        playbackRefreshTimeoutRef.current = null;
      }
    };
  }, [
    currentTrackProgressMs,
    currentlyPlaying?.album.duration_ms,
    currentlyPlaying?.duration_ms,
    currentlyPlaying?.uri,
    hasLoadedSpotifyPlayback,
    spotifySession
  ]);

  const voteOnQueueItem = async (
    queueItemId: number,
    voteStatus: QueueVoteRequest['voteStatus']
  ) => {
    setIsVotingQueueItemId(queueItemId);

    try {
      const response = await fetch(`${API_BASE_URL}/vote`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          queueItemId,
          userId: USER_ID,
          voteStatus
        } satisfies QueueVoteRequest)
      });

      if (!response.ok) {
        throw new Error('Unable to update the vote.');
      }

      const payload: RoomQueueItem[] = await response.json();
      setQueueTracks(payload);
      setQueueError('');
    } catch (error) {
      console.error(error);
      setQueueError(error instanceof Error ? error.message : 'Unable to update the vote.');
    } finally {
      setIsVotingQueueItemId(null);
    }
  };

  const syncBackendPlaybackToSpotify = async (playback: RoomPlaybackResponse | null) => {
    const session = readStoredSpotifySession();

    if (!session) {
      setTrackError('Connect your Spotify account to control Spotify playback.');
      return;
    }

    if (!playback?.hasCustomQueue) {
      return;
    }

    const uris = [
      playback.currentTrack?.path ?? null,
      ...playback.upcomingTracks.map((track) => track.path)
    ]
      .filter((path): path is string => Boolean(path))
      .map((path) => spotifyTrackPathToUri(path))
      .filter((uri): uri is string => Boolean(uri));

    if (uris.length === 0) {
      return;
    }

    const playbackSignature = uris.join('|');

    const desiredCurrentTrackUri = uris[0];
    const shouldPreserveProgress = Boolean(
      desiredCurrentTrackUri && desiredCurrentTrackUri === currentlyPlaying?.uri
    );

    clearPlaybackTimers();
    pendingPlaybackSignature.current = playbackSignature;

    try {
      const response = await fetch('https://api.spotify.com/v1/me/player/play', {
        method: 'PUT',
        headers: {
          Authorization: `${session.tokenType} ${session.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          uris,
          position_ms: shouldPreserveProgress ? currentTrackProgressMs : 0
        })
      });

      if (response.status === 401) {
        throw new Error('Spotify session expired. Please reconnect your account.');
      }

      if (!response.ok) {
        throw new Error('Unable to sync room playback to Spotify.');
      }

      setIsCurrentTrackPlaying(true);
      setTrackError('');
      lastSyncedPlaybackSignature.current = playbackSignature;

      window.setTimeout(() => {
        void fetchSpotifyPlayback();
      }, PLAYBACK_REFRESH_BUFFER_MS);
    } finally {
      pendingPlaybackSignature.current = '';
    }
  };

  const callRoomPlaybackEndpoint = async (
    action: 'next' | 'play',
    endpoint: 'next' | 'play'
  ) => {
    setActivePlayerAction(action);
    setTrackError('');

    try {
      const response = await fetch(`${API_BASE_URL}/playback/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          roomId,
          userId: USER_ID
        })
      });

      if (!response.ok) {
        throw new Error('Unable to update the room playback state.');
      }

      const payload: RoomPlaybackResponse = await response.json();
      setRoomPlayback(payload);
      await fetchRoomQueue();
      await syncBackendPlaybackToSpotify(payload);
    } catch (error) {
      console.error(error);
      setTrackError(error instanceof Error ? error.message : 'Unable to update room playback.');
    } finally {
      setActivePlayerAction(null);
    }
  };

  const callSpotifyPlayerEndpoint = async (
    action: 'pause' | 'play',
    endpoint: string,
    method: 'POST' | 'PUT'
  ) => {
    const session = readStoredSpotifySession();

    if (!session) {
      setTrackError('Connect your Spotify account to control Spotify playback.');
      return;
    }

    setActivePlayerAction(action);
    setTrackError('');

    try {
      const response = await fetch(`https://api.spotify.com/v1/me/player/${endpoint}`, {
        method,
        headers: {
          Authorization: `${session.tokenType} ${session.accessToken}`
        }
      });

      if (response.status === 401) {
        throw new Error('Spotify session expired. Please reconnect your account.');
      }

      if (!response.ok) {
        throw new Error('Unable to update Spotify playback.');
      }

      if (action === 'pause') {
        setIsCurrentTrackPlaying(false);
      }

      if (action === 'play') {
        setIsCurrentTrackPlaying(true);
      }

      window.setTimeout(() => {
        void fetchSpotifyPlayback();
      }, PLAYBACK_REFRESH_BUFFER_MS);
    } catch (error) {
      console.error(error);
      setTrackError(error instanceof Error ? error.message : 'Unable to update Spotify playback.');
    } finally {
      setActivePlayerAction(null);
    }
  };

  const artistNames = currentlyPlaying?.artists.map((artist) => artist.name).join(', ');
  const coverArtUrl = currentlyPlaying?.album.images[0]?.url;
  const trackUrl = currentlyPlaying?.external_urls?.spotify;
  const hasQueuedTracks = queueTracks.length > 0;
  const nextTrackLabel = queueTracks[0]
    ? `${queueTracks[0].track.name} - ${queueTracks[0].track.artist}`
    : 'No queued track found.';

  return (
    <IonPage>
      <Header backHref="/home" showBackButton={true} />
      <Header backHref="/home" showBackButton={true} />
      <IonContent fullscreen className="ion-padding">
        <div className={`room-page-content ${isRoomOwner ? 'room-page-content-with-player' : ''}`}>
        <div className={`room-page-content ${isRoomOwner ? 'room-page-content-with-player' : ''}`}>
        <div className='ion-display-flex ion-justify-content-center'>
          <IonButton
            className='ion-padding'
            color='warning'
            onClick={() => setIsSongSearchOpen(true)}
            disabled={!roomId}
          >
            <IonIcon icon={addOutline} className='ion-padding-end' />
          <IonButton
            className='ion-padding'
            color='warning'
            onClick={() => setIsSongSearchOpen(true)}
            disabled={!roomId}
          >
            <IonIcon icon={addOutline} className='ion-padding-end' />
            Propose a song
          </IonButton>
        </div>
        {!roomId && (
          <IonText color='warning'>
            <p className='room-banner-message'>Open a room from the room list to propose songs.</p>
          </IonText>
        )}
        {!roomId && (
          <IonText color='warning'>
            <p className='room-banner-message'>Open a room from the room list to propose songs.</p>
          </IonText>
        )}
        <IonCard>
          <IonCardSubtitle className='ion-padding-top ion-padding-start'>
            Currently playing :
          <IonCardSubtitle className='ion-padding-top ion-padding-start'>
            Currently playing :
          </IonCardSubtitle>
          <IonCardContent>
            {isTrackLoading && (
              <div className='currently-playing-state'>
                <IonSpinner name='crescent' />
              </div>
            )}
            {!isTrackLoading && !!trackError && (
              <IonText color='danger'>
                <p className='currently-playing-state'>{trackError}</p>
              </IonText>
            )}
            {!isTrackLoading && !trackError && !currentlyPlaying && (
              <p className='currently-playing-state'>
                No track is currently playing on the connected Spotify account.
              </p>
            )}
            {!isTrackLoading && !trackError && currentlyPlaying && (
              <div>
                <div className='currently-playing-card'>
                  {coverArtUrl && (
                    <img
                      src={coverArtUrl}
                      alt={`Cover art for ${currentlyPlaying.name}`}
                      className='currently-playing-artwork'
                    />
                  )}
                  <div className='currently-playing-copy'>
                    <div className='currently-playing-title'>{currentlyPlaying.name}</div>
                    <div className='currently-playing-meta'>{artistNames}</div>
                    <div className='currently-playing-meta'>{currentlyPlaying.album.name}</div>
                  </div>
                  {trackUrl && (
                    <a
                      href={trackUrl}
                      target='_blank'
                      rel='noreferrer'
                      className='currently-playing-link'
                    >
                      Open in Spotify
                    </a>
                  )}
                </div>
                <div className='next-track-container'>
                  Next track :
                  <div className='next-track-label'>{nextTrackLabel}</div>
                </div>
              </div>
            )}
          </IonCardContent>
          <IonCardContent>
            {isTrackLoading && (
              <div className='currently-playing-state'>
                <IonSpinner name='crescent' />
              </div>
            )}
            {!isTrackLoading && !!trackError && (
              <IonText color='danger'>
                <p className='currently-playing-state'>{trackError}</p>
              </IonText>
            )}
            {!isTrackLoading && !trackError && !currentlyPlaying && (
              <p className='currently-playing-state'>
                No track is currently playing on the connected Spotify account.
              </p>
            )}
            {!isTrackLoading && !trackError && currentlyPlaying && (
              <div>
                <div className='currently-playing-card'>
                  {coverArtUrl && (
                    <img
                      src={coverArtUrl}
                      alt={`Cover art for ${currentlyPlaying.name}`}
                      className='currently-playing-artwork'
                    />
                  )}
                  <div className='currently-playing-copy'>
                    <div className='currently-playing-title'>{currentlyPlaying.name}</div>
                    <div className='currently-playing-meta'>{artistNames}</div>
                    <div className='currently-playing-meta'>{currentlyPlaying.album.name}</div>
                  </div>
                  {trackUrl && (
                    <a
                      href={trackUrl}
                      target='_blank'
                      rel='noreferrer'
                      className='currently-playing-link'
                    >
                      Open in Spotify
                    </a>
                  )}
                </div>
                <div className='next-track-container'>
                  Next track :
                  <div className='next-track-label'>{nextTrackLabel}</div>
                </div>
              </div>
            )}
          </IonCardContent>
        </IonCard>
        <IonList>
          {isQueueLoading && (
            <IonItem lines='none'>
              <IonLabel className='queue-state'>
                <IonSpinner name='crescent' />
              </IonLabel>
            </IonItem>
          )}
          {!isQueueLoading && !!queueError && (
            <IonItem lines='none'>
              <IonLabel className='queue-state ion-text-wrap'>
                <IonText color='danger'>{queueError}</IonText>
              </IonLabel>
            </IonItem>
          )}
          {!isQueueLoading && !queueError && queueTracks.length === 0 && (
            <IonItem lines='none'>
              <IonLabel className='queue-state ion-text-wrap'>
                No queued tracks were found in this room.
              </IonLabel>
            </IonItem>
          )}
          {!isQueueLoading &&
            !queueError &&
            queueTracks.map((queueItem) => {
              const upvoteColor = getVoteButtonColor(queueItem.userVote, 'upvote');
              const downvoteColor = getVoteButtonColor(queueItem.userVote, 'downvote');

              return (
                <IonItem key={queueItem.id}>
                  <IonLabel>
                    <div className='list-item'>
                      <div className='queue-track-copy'>
                        <div className='queue-track-title'>{queueItem.track.name}</div>
                        <div className='queue-track-artist'>{queueItem.track.artist}</div>
                      </div>
                      <div className='queue-track-actions'>
                        <IonButton
                          color={upvoteColor}
                          fill='clear'
                          aria-label={`Vote ${queueItem.track.name} up`}
                          disabled={isVotingQueueItemId === queueItem.id}
                          onClick={() => void voteOnQueueItem(queueItem.id, 'upvote')}
                        >
                          <IonIcon icon={arrowUpOutline} />
                          <div className='ion-padding-start'>{queueItem.upvote}</div>
                        </IonButton>
                        <IonButton
                          color={downvoteColor}
                          fill='clear'
                          aria-label={`Vote ${queueItem.track.name} down`}
                          disabled={isVotingQueueItemId === queueItem.id}
                          onClick={() => void voteOnQueueItem(queueItem.id, 'downvote')}
                        >
                          <IonIcon icon={arrowDownOutline} />
                          <div className='ion-padding-start'>{queueItem.downvote}</div>
                        </IonButton>
                      </div>
                    </div>
                  </IonLabel>
                </IonItem>
              );
            })}
          {isQueueLoading && (
            <IonItem lines='none'>
              <IonLabel className='queue-state'>
                <IonSpinner name='crescent' />
              </IonLabel>
            </IonItem>
          )}
          {!isQueueLoading && !!queueError && (
            <IonItem lines='none'>
              <IonLabel className='queue-state ion-text-wrap'>
                <IonText color='danger'>{queueError}</IonText>
              </IonLabel>
            </IonItem>
          )}
          {!isQueueLoading && !queueError && queueTracks.length === 0 && (
            <IonItem lines='none'>
              <IonLabel className='queue-state ion-text-wrap'>
                No queued tracks were found in this room.
              </IonLabel>
            </IonItem>
          )}
          {!isQueueLoading &&
            !queueError &&
            queueTracks.map((queueItem) => {
              const upvoteColor = getVoteButtonColor(queueItem.userVote, 'upvote');
              const downvoteColor = getVoteButtonColor(queueItem.userVote, 'downvote');

              return (
                <IonItem key={queueItem.id}>
                  <IonLabel>
                    <div className='list-item'>
                      <div className='queue-track-copy'>
                        <div className='queue-track-title'>{queueItem.track.name}</div>
                        <div className='queue-track-artist'>{queueItem.track.artist}</div>
                      </div>
                      <div className='queue-track-actions'>
                        <IonButton
                          color={upvoteColor}
                          fill='clear'
                          aria-label={`Vote ${queueItem.track.name} up`}
                          disabled={isVotingQueueItemId === queueItem.id}
                          onClick={() => void voteOnQueueItem(queueItem.id, 'upvote')}
                        >
                          <IonIcon icon={arrowUpOutline} />
                          <div className='ion-padding-start'>{queueItem.upvote}</div>
                        </IonButton>
                        <IonButton
                          color={downvoteColor}
                          fill='clear'
                          aria-label={`Vote ${queueItem.track.name} down`}
                          disabled={isVotingQueueItemId === queueItem.id}
                          onClick={() => void voteOnQueueItem(queueItem.id, 'downvote')}
                        >
                          <IonIcon icon={arrowDownOutline} />
                          <div className='ion-padding-start'>{queueItem.downvote}</div>
                        </IonButton>
                      </div>
                    </div>
                  </IonLabel>
                </IonItem>
              );
            })}
        </IonList>
        </div>
        </div>
      </IonContent>
      {!isRoomDetailsLoading && isRoomOwner && (
        <PlayerController
          activeAction={activePlayerAction}
          disabled={!spotifySession}
          isPlaying={isCurrentTrackPlaying}
          isNextDisabled={!hasQueuedTracks}
          onNext={() => void callRoomPlaybackEndpoint('next', 'next')}
          onTogglePlayback={() =>
            void (
              isCurrentTrackPlaying
                ? callSpotifyPlayerEndpoint('pause', 'pause', 'PUT')
                : roomPlayback?.hasCustomQueue
                  ? callRoomPlaybackEndpoint('play', 'play')
                  : callSpotifyPlayerEndpoint('play', 'play', 'PUT')
            )
          }
        />
      )}
      {!isRoomDetailsLoading && !!roomDetailsError && (
        <IonText color='danger'>
          <p className='room-banner-message'>{roomDetailsError}</p>
        </IonText>
      )}
      <SongSearch
        isOpen={isSongSearchOpen}
        onClose={() => setIsSongSearchOpen(false)}
        onTrackQueued={() => {
          void fetchRoomQueue();
        }}
        roomId={roomId}
        session={spotifySession}
        userId={USER_ID}
      />
      {!isRoomDetailsLoading && isRoomOwner && (
        <PlayerController
          activeAction={activePlayerAction}
          disabled={!spotifySession}
          isPlaying={isCurrentTrackPlaying}
          isNextDisabled={!hasQueuedTracks}
          onNext={() => void callRoomPlaybackEndpoint('next', 'next')}
          onTogglePlayback={() =>
            void (
              isCurrentTrackPlaying
                ? callSpotifyPlayerEndpoint('pause', 'pause', 'PUT')
                : roomPlayback?.hasCustomQueue
                  ? callRoomPlaybackEndpoint('play', 'play')
                  : callSpotifyPlayerEndpoint('play', 'play', 'PUT')
            )
          }
        />
      )}
      {!isRoomDetailsLoading && !!roomDetailsError && (
        <IonText color='danger'>
          <p className='room-banner-message'>{roomDetailsError}</p>
        </IonText>
      )}
      <SongSearch
        isOpen={isSongSearchOpen}
        onClose={() => setIsSongSearchOpen(false)}
        onTrackQueued={() => {
          void fetchRoomQueue();
        }}
        roomId={roomId}
        session={spotifySession}
        userId={USER_ID}
      />
    </IonPage>
  );
};

export default Room;
