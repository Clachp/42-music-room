import { IonContent, IonHeader, IonButton, IonIcon, IonButtons, IonTitle, IonToolbar, IonPopover, IonList, IonItem, IonModal } from '@ionic/react';
import { personCircleOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import SpotifyOauthSettings from '../oauth/SpotifyOauthSettings';
import { SpotifySession } from '../../dto';
import "./Header.css";

const SESSION_STORAGE_KEY = 'spotify_oauth_session';
const USER_SETTINGS_MODAL = 'user-settings';

const clearStoredSpotifySession = () => {
  window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
};

const hasSpotifySessionExpired = (session: SpotifySession) =>
  !session.expiresAt || Date.now() >= session.expiresAt;

const readStoredSpotifySession = () => {
  const rawSession = window.sessionStorage.getItem(SESSION_STORAGE_KEY);

  if (!rawSession) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawSession) as SpotifySession;

    if (hasSpotifySessionExpired(parsed)) {
      clearStoredSpotifySession();
      return null;
    }

    return parsed;
  } catch (error) {
    console.error(error);
    clearStoredSpotifySession();
    return null;
  }
};

const parseSpotifySessionFromHash = (hash: string) => {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  const expiresIn = Number(params.get('expires_in'));
  const scope = params.get('scope');
  const tokenType = params.get('token_type');
  const user = params.get('spotify_user');

  if (!accessToken || !expiresIn || !scope || !tokenType || !user) {
    return null;
  }

  return {
    accessToken,
    email: params.get('spotify_email') ?? undefined,
    expiresAt: Date.now() + expiresIn * 1000,
    expiresIn,
    refreshToken: params.get('refresh_token') ?? undefined,
    scope,
    tokenType,
    user
  } satisfies SpotifySession;
};

const persistSpotifySession = (session: SpotifySession) => {
  window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
};

const Header: React.FC = () => {
  const history = useHistory();
  const location = useLocation();

  const [isUserSettingsModalOpen, setIsUserSettingsModalOpen] = useState(false);
  const [spotifySession, setSpotifySession] = useState<SpotifySession | null>(() => readStoredSpotifySession());
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const shouldOpenUserSettings = searchParams.get('modal') === USER_SETTINGS_MODAL;
    const spotifyResult = searchParams.get('spotify');
    const reason = searchParams.get('reason');
    const nextSession = parseSpotifySessionFromHash(location.hash);
    let shouldCleanupUrl = false;

    if (shouldOpenUserSettings) {
      setIsUserSettingsModalOpen(true);
    }

    if (spotifyResult === 'success' && nextSession) {
      persistSpotifySession(nextSession);
      setSpotifySession(nextSession);
      setAuthError('');
      setIsUserSettingsModalOpen(true);
      shouldCleanupUrl = true;
    }

    if (spotifyResult === 'error') {
      clearStoredSpotifySession();
      setSpotifySession(null);
      setAuthError(`Spotify connection failed${reason ? `: ${reason}` : '.'}`);
      setIsUserSettingsModalOpen(true);
      shouldCleanupUrl = true;
    }

    if (!spotifyResult && location.hash) {
      shouldCleanupUrl = true;
    }

    if (shouldCleanupUrl) {
      searchParams.delete('spotify');
      searchParams.delete('reason');

      history.replace({
        pathname: location.pathname,
        search: searchParams.toString() ? `?${searchParams.toString()}` : '',
        hash: ''
      });
    }
  }, [history, location.hash, location.pathname, location.search]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setSpotifySession((currentSession) => {
        if (!currentSession || !hasSpotifySessionExpired(currentSession)) {
          return currentSession;
        }

        clearStoredSpotifySession();
        setAuthError('Spotify session expired. Please reconnect.');
        return null;
      });
    }, 60_000);

    return () => window.clearInterval(intervalId);
  }, []);

  const syncModalQueryParam = (isOpen: boolean) => {
    const searchParams = new URLSearchParams(location.search);

    if (isOpen) {
      searchParams.set('modal', USER_SETTINGS_MODAL);
    } else {
      searchParams.delete('modal');
      searchParams.delete('spotify');
      searchParams.delete('reason');
    }

    history.replace({
      pathname: location.pathname,
      search: searchParams.toString() ? `?${searchParams.toString()}` : '',
      hash: ''
    });
  };

  const openUserSettingsModal = () => {
    setIsUserSettingsModalOpen(true);
    syncModalQueryParam(true);
  };

  const closeUserSettingsModal = () => {
    setIsUserSettingsModalOpen(false);
    syncModalQueryParam(false);
  };

  const handleDisconnectSpotify = () => {
    clearStoredSpotifySession();
    setSpotifySession(null);
    setAuthError('');
  };
    
  return (
    <div>
        <IonHeader>
            <IonToolbar>
                <IonTitle slot='start'>Music Room</IonTitle>
                <IonButtons slot='end'>
                <IonButton id="popover-button">
                    <IonIcon size='large' icon={personCircleOutline} />
                </IonButton>
                <IonPopover trigger="popover-button" dismissOnSelect={true}>
                    <IonContent>
                    <IonList>
                        <IonItem button={true} onClick={openUserSettingsModal}>
                        User Settings
                        </IonItem>
                        <IonItem button={true}>
                        Disconnect
                        </IonItem>
                    </IonList>
                    </IonContent>
                </IonPopover>
                </IonButtons>
            </IonToolbar>
        </IonHeader>
        <IonModal
            isOpen={isUserSettingsModalOpen}
            onDidDismiss={closeUserSettingsModal}
            initialBreakpoint={0.5} 
            breakpoints={[0.5, 0.75, 1]}
        >
            <IonHeader>
                <IonToolbar>
                <IonTitle>User Settings</IonTitle>
                <IonButtons slot="end">
                    <IonButton onClick={closeUserSettingsModal}>Close</IonButton>
                </IonButtons>
                </IonToolbar>
            </IonHeader>
            <IonContent>
                <div className="user-settings-container">
                    <SpotifyOauthSettings
                      authError={authError}
                      onDisconnect={handleDisconnectSpotify}
                      session={spotifySession}
                    />
                </div>
            </IonContent>
        </IonModal>
    </div>
  );
};

export default Header;
