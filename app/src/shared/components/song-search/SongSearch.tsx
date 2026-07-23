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
import { queueTrack as queueTrackInRoom } from '@services/Room.service';
import { getSpotifyAlbumTracks, searchSpotify } from '@services/Spotify.service';
const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_RESULT_LIMIT = 10;

type SongSearchProps = {
  canControlPlayer: boolean;
  hasCurrentTrack: boolean;
  isOpen: boolean;
  roomId: number;
  userId: string;
  onClose: () => void;
  onPlayTrack: (track: SpotifyTrackSummary) => Promise<void>;
  onPlayerPermissionDenied: () => void;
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
  roomId,
  userId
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
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (!roomId || !userId) {
      setResults(emptySearchResults);
      setErrorMessage('Join a room to search and propose songs.');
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

    const loadResults = async () => {
      setIsLoading(true);
      setErrorMessage('');

      try {
        if (selectedArtist) {
          if (trimmedQuery) {
            const payload = await searchSpotify(
              roomId,
              userId,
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
            const payload = await searchSpotify(
              roomId,
              userId,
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

        const payload = await searchSpotify(roomId, userId, trimmedQuery, ['artist', 'album', 'track'], 8);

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
  }, [isOpen, query, roomId, selectedAlbum, selectedArtist, userId]);

  const loadAlbumTracks = async (album: SpotifyAlbumSummary) => {
    if (!roomId || !userId) {
      return;
    }

    setSelectedArtist(null);
    setSelectedAlbum(album);
    setIsLoading(true);
    setErrorMessage('');

    try {
      const payload = await getSpotifyAlbumTracks(roomId, userId, album.id) as {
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
    if (isSubmitting) {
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
      },
      userId
    };

    try {
      await queueTrackInRoom(payload);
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
        message: 'Unable to add this track to the queue',
        position: 'bottom',
        color: 'danger'
      });
    } finally {
      setIsSubmitting(null);
    }
  };

  const handlePlayTrack = async (track: SpotifyTrackSummary) => {
    if (isSubmitting) {
      return;
    }

    if (!canControlPlayer) {
      onPlayerPermissionDenied();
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
                          {hasCurrentTrack && (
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
