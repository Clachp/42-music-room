import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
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
import './Room.css';
import Header from '../../shared/components/header/Header';
import { SpotifySession } from '../../shared/dto';

const SPOTIFY_SESSION_STORAGE_KEY = 'spotify_oauth_session';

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

const Room: React.FC = () => {
  const [currentlyPlaying, setCurrentlyPlaying] = useState<SpotifyTrackItem | null>(null);
  const [isTrackLoading, setIsTrackLoading] = useState(true);
  const [trackError, setTrackError] = useState('');

  let voteNb = 5;
  let songName = 'The Anthem'

  useEffect(() => {
    const fetchCurrentlyPlaying = async () => {
      setIsTrackLoading(true);
      setTrackError('');

      const rawSession = window.sessionStorage.getItem(SPOTIFY_SESSION_STORAGE_KEY);

      if (!rawSession) {
        setCurrentlyPlaying(null);
        setIsTrackLoading(false);
        return;
      }

      let session: SpotifySession;

      try {
        session = JSON.parse(rawSession) as SpotifySession;
      } catch (error) {
        console.error(error);
        window.sessionStorage.removeItem(SPOTIFY_SESSION_STORAGE_KEY);
        setCurrentlyPlaying(null);
        setTrackError('Spotify session is invalid. Please reconnect your account.');
        setIsTrackLoading(false);
        return;
      }

      try {
        const response = await fetch('https://api.spotify.com/v1/me/player/currently-playing', {
          headers: {
            Authorization: `${session.tokenType} ${session.accessToken}`
          }
        });

        if (response.status === 204) {
          setCurrentlyPlaying(null);
          return;
        }

        if (response.status === 401) {
          throw new Error('Spotify session expired. Please reconnect your account.');
        }

        if (!response.ok) {
          throw new Error('Unable to load the current Spotify track.');
        }

        const payload: CurrentlyPlayingResponse = await response.json();
        setCurrentlyPlaying(payload.item);
      } catch (error) {
        console.error(error);
        setCurrentlyPlaying(null);
        setTrackError(
          error instanceof Error ? error.message : 'Unable to load the current Spotify track.'
        );
      } finally {
        setIsTrackLoading(false);
      }
    };

    void fetchCurrentlyPlaying();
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
          <IonButton className='ion-padding' color='warning'>
            <IonIcon icon={addOutline} className='ion-padding-end'/>
            Propose a song
          </IonButton>
        </div>
        <IonCard>
          <IonCardSubtitle className='ion-padding'>
            Currently playing : 
          </IonCardSubtitle>
          <IonCardHeader>
            <IonCardTitle>My Room</IonCardTitle>
          </IonCardHeader>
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
              <div className='currently-playing-card'>
                {coverArtUrl && (
                  <img
                    src={coverArtUrl}
                    alt={`Cover art for ${currentlyPlaying.name}`}
                    className='currently-playing-artwork'
                  />
                )}
                <div className='currently-playing-copy'>
                  <div className='currently-playing-label'>Now playing</div>
                  <div className='currently-playing-title'>{currentlyPlaying.name}</div>
                  <div className='currently-playing-meta'>{artistNames}</div>
                  <div className='currently-playing-meta'>{currentlyPlaying.album.name}</div>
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
              </div>
            )}
          </IonCardContent>
        </IonCard>
        <IonList>
          <IonItem>
            <IonLabel>
              <div className='list-item'>
                {songName}
                <div>
                  <IonButton color='dark'>
                    <IonIcon icon={arrowUpOutline} />
                  </IonButton>
                  <IonButton color='dark'>
                    <IonIcon icon={arrowDownOutline} />
                  </IonButton>
                </div>
              </div>
            </IonLabel>
          </IonItem>
          <IonItem>
            <IonLabel>Mega Man X</IonLabel>
          </IonItem>
          <IonItem>
            <IonLabel>The Legend of Zelda</IonLabel>
          </IonItem>
          <IonItem>
            <IonLabel>Pac-Man</IonLabel>
          </IonItem>
          <IonItem>
            <IonLabel>Super Mario World</IonLabel>
          </IonItem>
        </IonList>
      </IonContent>
    </IonPage>
  );
};

export default Room;
