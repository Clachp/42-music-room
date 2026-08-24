import {
  IonAvatar,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonSearchbar,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
  useIonToast
} from '@ionic/react';
import { addOutline, playOutline } from 'ionicons/icons';
import { memo, startTransition, useEffect, useRef, useState } from 'react';
import {
  QueueTrackRequest,
  SpotifyAlbumSummary,
  SpotifyArtistSummary,
  SpotifySearchResults,
  SpotifyTrackSummary
} from '@dto';
import './SongSearch.css';
import { getErrorMessage } from '@services/apiFetch';
import { queueTrack as queueTrackInRoom } from '@services/Room.service';
import { getSpotifyAlbumTracks, searchSpotify } from '@services/Spotify.service';
import { addTrackToPlaylist, getPlaylistAlbumTracks, getPlaylistTracks, searchPlaylistTracks } from '@services/Playlist.service';
const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_RESULT_LIMIT = 10;

type SongSearchProps = {
  isOpen: boolean;
  onClose: () => void;
  onTrackQueued?: () => void;

  // Room mode
  roomId?: number;
  canControlPlayer?: boolean;
  hasCurrentTrack?: boolean;
  onPlayTrack?: (track: SpotifyTrackSummary) => Promise<void>;
  onPlayerPermissionDenied?: () => void;

  // Playlist mode
  playlistId?: number;
};

const emptySearchResults: SpotifySearchResults = {
  albums: [],
  artists: [],
  tracks: []
};

const normalizeArtist = (artist: SpotifyArtistSummary) => ({
  id: artist.id,
  images: artist.images ?? [],
  name: artist.name
});

const normalizeAlbum = (
  album: Pick<SpotifyAlbumSummary, 'id' | 'images' | 'name'> & {
    artists?: SpotifyArtistSummary[];
  }
): SpotifyAlbumSummary => ({
  artists: (album.artists ?? []).map(normalizeArtist),
  id: album.id,
  images: album.images ?? [],
  name: album.name
});

const normalizeTrack = (
  track: Pick<SpotifyTrackSummary, 'id' | 'name' | 'uri'> & {
    album: SpotifyAlbumSummary;
    artists: SpotifyArtistSummary[];
    external_urls?: {
      spotify?: string;
    };
  }
): SpotifyTrackSummary => ({
  album: normalizeAlbum(track.album),
  artists: (track.artists ?? []).map(normalizeArtist),
  external_urls: track.external_urls,
  id: track.id,
  name: track.name,
  uri: track.uri
});

const matchesArtist = (track: SpotifyTrackSummary, artistId: string) =>
  track.artists.some((artist) => artist.id === artistId);

const SongSearch: React.FC<SongSearchProps> = memo(({
  canControlPlayer,
  hasCurrentTrack,
  isOpen,
  onClose,
  onPlayTrack,
  onPlayerPermissionDenied,
  onTrackQueued,
  roomId,
  playlistId
}) => {
  const [presentToast] = useIonToast();
  const [query, setQuery] = useState('');
  const [generalSearchQuery, setGeneralSearchQuery] = useState('');
  const [results, setResults] = useState<SpotifySearchResults>(emptySearchResults);
  const [selectedArtist, setSelectedArtist] = useState<SpotifyArtistSummary | null>(null);
  const [selectedAlbum, setSelectedAlbum] = useState<SpotifyAlbumSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [existingTrackUris, setExistingTrackUris] = useState<Set<string>>(new Set());
  const latestSearchRequestId = useRef(0);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setGeneralSearchQuery('');
      setResults(emptySearchResults);
      setSelectedArtist(null);
      setSelectedAlbum(null);
      setIsLoading(false);
      setIsSubmitting(null);
      setErrorMessage('');
      setExistingTrackUris(new Set());
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !playlistId) return;
    let cancelled = false;

    getPlaylistTracks(playlistId)
      .then((response) => {
        if (cancelled) return;
        const uris = response.items
          .map((entry) => entry.item?.uri)
          .filter((uri): uri is string => !!uri);
        setExistingTrackUris(new Set(uris));
      })
      .catch((error) => console.error(error));

    return () => {
      cancelled = true;
    };
  }, [isOpen, playlistId]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (!roomId && !playlistId) {
      setResults(emptySearchResults);
      setErrorMessage('Nothing to search in.');
      return;
    }

    if (selectedAlbum) {
      return;
    }

    const controller = new AbortController();
    const trimmedQuery = query.trim();
    const requestId = ++latestSearchRequestId.current;
    const applyIfCurrent = (nextResults: SpotifySearchResults) => {
      if (controller.signal.aborted || requestId !== latestSearchRequestId.current) {
        return;
      }

      startTransition(() => {
        setResults(nextResults);
      });
    };

    const runSearch = (searchQuery: string, types: Array<'artist' | 'album' | 'track'>, limit: number) => {
      if (roomId) return searchSpotify(roomId, searchQuery, types, limit);
      if (playlistId) return searchPlaylistTracks(playlistId, searchQuery, types, limit);
      return Promise.resolve({ albums: { items: [] }, artists: { items: [] }, tracks: { items: [] } });
    };

    const loadResults = async () => {
      setIsLoading(true);
      setErrorMessage('');

      try {
        if (selectedArtist) {
          if (trimmedQuery) {
            const payload = await runSearch(
              `track:${trimmedQuery} artist:${selectedArtist.name}`,
              ['track'],
              SEARCH_RESULT_LIMIT
            );

            applyIfCurrent({
              albums: [],
              artists: [],
              tracks: (payload.tracks?.items ?? [])
                .map(normalizeTrack)
                .filter((track) => matchesArtist(track, selectedArtist.id))
            });
          } else {
            const payload = await runSearch(
              `artist:${selectedArtist.name}`,
              ['track'],
              SEARCH_RESULT_LIMIT
            );

            applyIfCurrent({
              albums: [],
              artists: [],
              tracks: (payload.tracks?.items ?? [])
                .map(normalizeTrack)
                .filter((track) => matchesArtist(track, selectedArtist.id))
            });
          }

          return;
        }

        if (!trimmedQuery) {
          applyIfCurrent(emptySearchResults);
          return;
        }

        const payload = await runSearch(trimmedQuery, ['artist', 'album', 'track'], 8);

        applyIfCurrent({
          albums: (payload.albums?.items ?? []).map(normalizeAlbum),
          artists: (payload.artists?.items ?? []).map(normalizeArtist),
          tracks: (payload.tracks?.items ?? []).map(normalizeTrack)
        });
      } catch (error) {
        if (controller.signal.aborted || requestId !== latestSearchRequestId.current) {
          return;
        }

        console.error(error);
        setResults(emptySearchResults);
        setErrorMessage('Unable to search Spotify right now.');
      } finally {
        if (!controller.signal.aborted && requestId === latestSearchRequestId.current) {
          setIsLoading(false);
        }
      }
    };

    const timeoutId = window.setTimeout(() => {
      void loadResults();
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, [isOpen, playlistId, query, roomId, selectedAlbum, selectedArtist]);

  const loadAlbumTracks = async (album: SpotifyAlbumSummary) => {
    if (!roomId && !playlistId) {
      return;
    }

    setSelectedArtist(null);
    setSelectedAlbum(album);
    setIsLoading(true);
    setErrorMessage('');

    try {
      const payload = (roomId
        ? await getSpotifyAlbumTracks(roomId, album.id)
        : await getPlaylistAlbumTracks(playlistId!, album.id)) as {
        items: Array<{
          artists: SpotifyArtistSummary[];
          external_urls?: {
            spotify?: string;
          };
          id: string;
          name: string;
          uri: string;
        }>;
      };

      setResults({
        albums: [],
        artists: [],
        tracks: (payload.items ?? []).map((track) =>
          normalizeTrack({
            ...track,
            album
          })
        )
      });
    } catch (error) {
      console.error(error);
      setResults(emptySearchResults);
      setErrorMessage('Unable to load album tracks right now.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQueueTrack = async (track: SpotifyTrackSummary) => {
    if (isSubmitting || !roomId) {
      return;
    }

    setIsSubmitting(`queue:${track.id}`);

    const payload: QueueTrackRequest = {
      roomId,
      track: {
        album: track.album.name,
        artist: track.artists.map((artist) => artist.name).join(', '),
        name: track.name,
        path: track.uri
      }
    };

    try {
      await queueTrackInRoom(payload);
      onTrackQueued?.();
      onClose();

      await presentToast({
        duration: 1800,
        message: 'Track successfully added to the queue',
        position: 'bottom',
        color: 'success'
      });
    } catch (error) {
      console.error(error);
      await presentToast({
        duration: 2200,
        message: getErrorMessage(error, 'Unable to add this track to the queue'),
        position: 'bottom',
        color: 'danger'
      });
    } finally {
      setIsSubmitting(null);
    }
  };

  const handlePlayTrack = async (track: SpotifyTrackSummary) => {
    if (isSubmitting || !onPlayTrack) {
      return;
    }

    if (!canControlPlayer) {
      onPlayerPermissionDenied?.();
      return;
    }

    setIsSubmitting(`play:${track.id}`);

    try {
      await onPlayTrack(track);
      onClose();

      await presentToast({
        duration: 1800,
        message: 'Track is now playing',
        position: 'bottom',
        color: 'success'
      });
    } catch (error) {
      console.error(error);
      await presentToast({
        duration: 2200,
        message: 'Unable to play this track',
        position: 'bottom',
        color: 'danger'
      });
    } finally {
      setIsSubmitting(null);
    }
  };

  const handleAddToPlaylist = async (track: SpotifyTrackSummary) => {
    if (isSubmitting || !playlistId) {
      return;
    }

    setIsSubmitting(`add:${track.id}`);

    try {
      await addTrackToPlaylist(playlistId, track.uri);
      setExistingTrackUris((current) => new Set(current).add(track.uri));

      await presentToast({
        duration: 1800,
        message: 'Track added to the playlist',
        position: 'bottom',
        color: 'success'
      });
    } catch (error) {
      console.error(error);
      await presentToast({
        duration: 2200,
        message: 'Unable to add this track to the playlist',
        position: 'bottom',
        color: 'danger'
      });
    } finally {
      setIsSubmitting(null);
    }
  };

  const clearSelection = () => {
    setSelectedArtist(null);
    setSelectedAlbum(null);
    setQuery(generalSearchQuery);
    setResults(emptySearchResults);
    setErrorMessage('');
  };

  const renderEmptyState = (message: string) => (
    <IonText color='medium'>
      <p className='song-search-card-empty'>{message}</p>
    </IonText>
  );

  const shouldHideSearchBar = Boolean(selectedAlbum);
  const selectedContext = selectedAlbum ?? selectedArtist;
  const searchPlaceholder = selectedArtist
    ? 'Search for a track by this artist'
    : 'Search for a track, artist or album';

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} initialBreakpoint={1} breakpoints={[1]}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Propose a Song</IonTitle>
          <IonButtons slot='end'>
            <IonButton onClick={onClose}>Close</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className='song-search-modal-content'>
        <div className='song-search-modal-body'>
          <div className={`song-search-bar-shell${shouldHideSearchBar ? ' song-search-bar-shell-hidden' : ''}`}>
            <IonSearchbar
              color='light'
              value={query}
              onIonInput={(event) => {
                const nextValue = event.detail.value ?? '';
                setQuery(nextValue);

                if (!selectedArtist && !selectedAlbum) {
                  setGeneralSearchQuery(nextValue);
                }
              }}
              placeholder={searchPlaceholder}
              animated
              className='song-search-input'
            />
          </div>

          {selectedContext && (
            <div className='song-search-selection'>
              <IonAvatar className='song-search-selection-avatar'>
                <img
                  src={selectedContext.images[0]?.url ?? ''}
                  alt={selectedContext.name}
                />
              </IonAvatar>
              <div className='song-search-selection-copy'>
                <div className='song-search-selection-label'>
                  {selectedAlbum ? 'Album' : 'Artist'}
                </div>
                <div className='song-search-selection-title'>{selectedContext.name}</div>
              </div>
              <IonButton fill='outline' size='small' color='light' onClick={clearSelection}>
                Reset
              </IonButton>
            </div>
          )}

          {!!errorMessage && (
            <IonText color='danger'>
              <p className='song-search-feedback'>{errorMessage}</p>
            </IonText>
          )}

          {isLoading && (
            <div className='song-search-loading'>
              <IonSpinner name='crescent' />
            </div>
          )}

          <div className='song-search-card-stack'>
            <IonCard className={`song-search-card${selectedArtist || selectedAlbum ? ' song-search-card-hidden' : ''}`}>
              <IonCardContent>
                <div className='song-search-card-title'>Artists</div>
                {!results.artists.length &&
                  !isLoading &&
                  !query.trim() &&
                  renderEmptyState('Start typing to search artists.')}
                {!results.artists.length &&
                  !isLoading &&
                  !!query.trim() &&
                  renderEmptyState('No artists found for this search.')}
                {!!results.artists.length && (
                  <IonList lines='none' className='song-search-result-list'>
                    {results.artists.map((artist) => (
                      <IonItem
                        button
                        key={artist.id}
                        className='song-search-result-item'
                        onClick={() => {
                          setSelectedAlbum(null);
                          setSelectedArtist(artist);
                          setGeneralSearchQuery(query);
                          setQuery('');
                        }}
                      >
                        <IonAvatar slot='start'>
                          <img src={artist.images[0]?.url ?? ''} alt={artist.name} />
                        </IonAvatar>
                        <IonLabel>{artist.name}</IonLabel>
                      </IonItem>
                    ))}
                  </IonList>
                )}
              </IonCardContent>
            </IonCard>

            <IonCard className={`song-search-card${selectedArtist || selectedAlbum ? ' song-search-card-hidden' : ''}`}>
              <IonCardContent>
                <div className='song-search-card-title'>Albums</div>
                {!results.albums.length &&
                  !isLoading &&
                  !query.trim() &&
                  renderEmptyState('Search to browse matching albums.')}
                {!results.albums.length &&
                  !isLoading &&
                  !!query.trim() &&
                  renderEmptyState('No albums found for this search.')}
                {!!results.albums.length && (
                  <IonList lines='none' className='song-search-result-list'>
                    {results.albums.map((album) => (
                      <IonItem
                        button
                        key={album.id}
                        className='song-search-result-item'
                        onClick={() => {
                          setGeneralSearchQuery(query);
                          void loadAlbumTracks(album);
                        }}
                      >
                        <IonAvatar slot='start'>
                          <img src={album.images[0]?.url ?? ''} alt={album.name} />
                        </IonAvatar>
                        <IonLabel>
                          <div>{album.name}</div>
                          <div className='song-search-result-meta'>
                            {album.artists.map((artist) => artist.name).join(', ')}
                          </div>
                        </IonLabel>
                      </IonItem>
                    ))}
                  </IonList>
                )}
              </IonCardContent>
            </IonCard>

            <IonCard className='song-search-card song-search-card-tracks'>
              <IonCardContent>
                <div className='song-search-card-title'>Tracks</div>
                {!results.tracks.length &&
                  !isLoading &&
                  !selectedArtist &&
                  !selectedAlbum &&
                  renderEmptyState('Search to see matching tracks here.')}
                {!results.tracks.length &&
                  !isLoading &&
                  !!selectedArtist &&
                  renderEmptyState('No tracks found for this artist search.')}
                {!results.tracks.length &&
                  !isLoading &&
                  !!selectedAlbum &&
                  renderEmptyState('No tracks were found for this album.')}
                {!!results.tracks.length && (
                  <IonList lines='none' className='song-search-result-list'>
                    {results.tracks.map((track) => (
                      <IonItem
                        key={track.id}
                        className='song-search-result-item'
                      >
                        <IonAvatar slot='start'>
                          <img src={track.album.images[0]?.url ?? ''} alt={track.name} />
                        </IonAvatar>
                        <IonLabel>
                          <div>{track.name}</div>
                          <div className='song-search-result-meta'>
                            {track.artists.map((artist) => artist.name).join(', ')}
                          </div>
                        </IonLabel>
                        <IonButtons slot='end' className='song-search-track-actions'>
                          {onPlayTrack && (
                            <IonButton
                              fill='clear'
                              aria-label={`Play ${track.name}`}
                              disabled={isSubmitting !== null}
                              onClick={() => void handlePlayTrack(track)}
                            >
                              {isSubmitting === `play:${track.id}` ? (
                                <IonSpinner name='crescent' />
                              ) : (
                                <IonIcon icon={playOutline} />
                              )}
                            </IonButton>
                          )}
                          {onPlayTrack && hasCurrentTrack && (
                            <IonButton
                              fill='clear'
                              aria-label={`Add ${track.name} to queue`}
                              disabled={isSubmitting !== null}
                              onClick={() => void handleQueueTrack(track)}
                            >
                              {isSubmitting === `queue:${track.id}` ? (
                                <IonSpinner name='crescent' />
                              ) : (
                                <IonIcon icon={addOutline} />
                              )}
                            </IonButton>
                          )}
                          {playlistId && (
                            <IonButton
                              fill='clear'
                              aria-label={
                                existingTrackUris.has(track.uri)
                                  ? `${track.name} already added`
                                  : `Add ${track.name} to playlist`
                              }
                              disabled={isSubmitting !== null || existingTrackUris.has(track.uri)}
                              onClick={() => void handleAddToPlaylist(track)}
                            >
                              {isSubmitting === `add:${track.id}` ? (
                                <IonSpinner name='crescent' />
                              ) : (
                                <IonIcon icon={addOutline} />
                              )}
                            </IonButton>
                          )}
                        </IonButtons>
                      </IonItem>
                    ))}
                  </IonList>
                )}
              </IonCardContent>
            </IonCard>
          </div>
        </div>
      </IonContent>
    </IonModal>
  );
});

export default SongSearch;
