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
import { arrowUpOutline, arrowDownOutline, addOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import './Room.css';
import Header from '../../shared/components/header/Header';
import { SpotifySession } from '../../shared/dto';
import SongSearch from '../../shared/components/song-search/SongSearch';

const SPOTIFY_SESSION_STORAGE_KEY = 'spotify_oauth_session';
const USER_ID = 1;

type SpotifyTrackArtist = {
  name: string;
};

type SpotifyTrackImage = {
  url: string;
};

type SpotifyTrackItem = {
  album: {
    images: SpotifyTrackImage[];
    name: string;
  };
  artists: SpotifyTrackArtist[];
  external_urls?: {
    spotify?: string;
  };
  name: string;
};

type CurrentlyPlayingResponse = {
  item: SpotifyTrackItem | null;
};

type SpotifyQueueResponse = {
  queue: SpotifyTrackItem[];
};

const QUEUE_LIMIT = 10;

const hasSpotifySessionExpired = (session: SpotifySession) =>
  !session.expiresAt || Date.now() >= session.expiresAt;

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
  const location = useLocation();
  const [currentlyPlaying, setCurrentlyPlaying] = useState<SpotifyTrackItem | null>(null);
  const [isTrackLoading, setIsTrackLoading] = useState(true);
  const [trackError, setTrackError] = useState('');
  const [queueTracks, setQueueTracks] = useState<SpotifyTrackItem[]>([]);
  const [isQueueLoading, setIsQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState('');
  const [isSongSearchOpen, setIsSongSearchOpen] = useState(false);

  const voteNb = 5;
  const roomId = Number(new URLSearchParams(location.search).get('id'));
  const spotifySession = readStoredSpotifySession();

  useEffect(() => {
    const fetchSpotifyPlayback = async () => {
      setIsTrackLoading(true);
      setIsQueueLoading(true);
      setTrackError('');
      setQueueError('');

      const session = readStoredSpotifySession();

      if (!session) {
        setCurrentlyPlaying(null);
        setQueueTracks([]);
        setTrackError('Connect your Spotify account to view the current track.');
        setQueueError('Connect your Spotify account to load the room queue.');
        setIsTrackLoading(false);
        setIsQueueLoading(false);
        return;
      }

      try {
        const authorizationHeaders = {
          Authorization: `${session.tokenType} ${session.accessToken}`
        };

        const [currentlyPlayingResponse, queueResponse] = await Promise.all([
          fetch('https://api.spotify.com/v1/me/player/currently-playing', {
            headers: authorizationHeaders
          }),
          fetch('https://api.spotify.com/v1/me/player/queue', {
            headers: authorizationHeaders
          })
        ]);

        if (currentlyPlayingResponse.status === 204) {
          setCurrentlyPlaying(null);
        } else if (currentlyPlayingResponse.status === 401 || queueResponse.status === 401) {
          throw new Error('Spotify session expired. Please reconnect your account.');
        } else {
          if (!currentlyPlayingResponse.ok) {
            throw new Error('Unable to load the current Spotify track.');
          }

          const currentlyPlayingPayload: CurrentlyPlayingResponse =
            await currentlyPlayingResponse.json();
          setCurrentlyPlaying(currentlyPlayingPayload.item);
        }

        if (!queueResponse.ok) {
          throw new Error('Unable to load the Spotify queue.');
        }

        const queuePayload: SpotifyQueueResponse = await queueResponse.json();
        setQueueTracks(queuePayload.queue.slice(0, QUEUE_LIMIT));
      } catch (error) {
        console.error(error);
        setCurrentlyPlaying(null);
        setQueueTracks([]);

        const message =
          error instanceof Error ? error.message : 'Unable to load Spotify playback details.';
        setTrackError(message);
        setQueueError(message);
      } finally {
        setIsTrackLoading(false);
        setIsQueueLoading(false);
      }
    };

    void fetchSpotifyPlayback();
  }, []);

  const artistNames = currentlyPlaying?.artists.map((artist) => artist.name).join(', ');
  const coverArtUrl = currentlyPlaying?.album.images[0]?.url;
  const trackUrl = currentlyPlaying?.external_urls?.spotify;

  return (
    <IonPage>
      <Header />
      <IonContent fullscreen className="ion-padding">
        <div className='ion-padding'>You have {voteNb} votes remaining</div>
        <div className='ion-display-flex ion-justify-content-center'>
          <IonButton
            className='ion-padding'
            color='warning'
            onClick={() => setIsSongSearchOpen(true)}
            disabled={!roomId}
          >
            <IonIcon icon={addOutline} className='ion-padding-end'/>
            Propose a song
          </IonButton>
        </div>
        {!roomId && (
          <IonText color='warning'>
            <p className='room-banner-message'>Open a room from the room list to propose songs.</p>
          </IonText>
        )}
        <IonCard>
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
                  <div className='next-track-label'>
                    {
                      queueTracks[0].name + " - " + 
                      queueTracks[0].artists.map(artist => artist.name)
                    }
                  </div>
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
                No upcoming tracks were found in the connected Spotify queue.
              </IonLabel>
            </IonItem>
          )}
          {!isQueueLoading &&
            !queueError &&
            queueTracks.map((track, index) => {
              const queueArtistNames = track.artists.map((artist) => artist.name).join(', ');

              return (
                <IonItem key={`${track.name}-${index}`}>
                  <IonLabel>
                    <div className='list-item'>
                      <div className='queue-track-copy'>
                        <div className='queue-track-title'>{track.name}</div>
                        <div className='queue-track-artist'>{queueArtistNames}</div>
                      </div>
                      <div className='queue-track-actions'>
                        <IonButton color='dark' fill='clear' aria-label={`Vote ${track.name} up`}>
                          <IonIcon icon={arrowUpOutline} />
                        </IonButton>
                        <IonButton
                          color='dark'
                          fill='clear'
                          aria-label={`Vote ${track.name} down`}
                        >
                          <IonIcon icon={arrowDownOutline} />
                        </IonButton>
                      </div>
                    </div>
                  </IonLabel>
                </IonItem>
              );
            })}
        </IonList>
      </IonContent>
      <SongSearch
        isOpen={isSongSearchOpen}
        onClose={() => setIsSongSearchOpen(false)}
        roomId={roomId}
        session={spotifySession}
        userId={USER_ID}
      />
    </IonPage>
  );
};

export default Room;
