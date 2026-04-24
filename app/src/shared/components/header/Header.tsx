import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonList,
  IonModal,
  IonPopover,
  IonTitle,
  IonToolbar
} from '@ionic/react';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonList,
  IonModal,
  IonPopover,
  IonTitle,
  IonToolbar
} from '@ionic/react';
import { personCircleOutline } from 'ionicons/icons';
import { useEffect, useState } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import type { MouseEvent as ReactMouseEvent } from 'react';
import SpotifyOauthSettings from '@components/oauth/SpotifyOauthSettings';
import { SpotifySession } from '@dto';
import "./Header.css";
import { useAuth } from '@context/AuthContext';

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

type HeaderProps = {
  backHref?: string;
  showBackButton?: boolean;
  title?: string;
};

const Header: React.FC<HeaderProps> = ({
  backHref = '/home',
  showBackButton = false,
  title = 'Music Room'
}) => {
  const history = useHistory();
  const location = useLocation();

  const [isUserSettingsModalOpen, setIsUserSettingsModalOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuEvent, setUserMenuEvent] = useState<Event | undefined>(undefined);
  const [spotifySession, setSpotifySession] = useState<SpotifySession | null>(() => readStoredSpotifySession());
  const [authError, setAuthError] = useState('');
  const { user } = useAuth();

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
    setIsUserMenuOpen(false);
    setIsUserSettingsModalOpen(true);
    syncModalQueryParam(true);
  };

  const closeUserSettingsModal = () => {
    setIsUserSettingsModalOpen(false);
    syncModalQueryParam(false);
  };

  const handleDisconnectSpotify = () => {
    setIsUserMenuOpen(false);
    clearStoredSpotifySession();
    setSpotifySession(null);
    setAuthError('');
  };

  const openUserMenu = (event: ReactMouseEvent<HTMLIonButtonElement>) => {
    setUserMenuEvent(event.nativeEvent);
    setIsUserMenuOpen(true);
  };

  const closeUserMenu = (event?: CustomEvent<any>) => {
    if (!event || event.detail.role !== 'backdrop') {
      setUserMenuEvent(undefined);
    }

    setIsUserMenuOpen(false);
  };

  const { logout } = useAuth();

  const handleLogout = async () => {
    setIsUserMenuOpen(false);
    handleDisconnectSpotify();
    await logout();
  };

  return (
    <>
      <IonHeader>
    <>
      <IonHeader>
        <IonToolbar>
          {showBackButton && (
            <IonButtons slot="start">
              <IonBackButton defaultHref={backHref} />
            </IonButtons>
          )}
          <IonTitle>{title}</IonTitle>
          {user && (<div slot="primary"><p>Hello {user.name}</p></div>)}
          <IonButtons slot='end'>
            <IonButton onClick={openUserMenu}>
              <IonIcon size='large' icon={personCircleOutline} />
            </IonButton>
            <IonPopover
              event={userMenuEvent}
              isOpen={isUserMenuOpen}
              onDidDismiss={closeUserMenu}
              dismissOnSelect={true}
            >
              <IonContent>
            <IonPopover
              event={userMenuEvent}
              isOpen={isUserMenuOpen}
              onDidDismiss={closeUserMenu}
              dismissOnSelect={true}
            >
              <IonContent>
                <IonList>
                  <IonItem button={true} onClick={openUserSettingsModal}>
                  <IonItem button={true} onClick={openUserSettingsModal}>
                    User Settings
                  </IonItem>
                  <IonItem button={true} onClick={handleLogout}>
                    Disconnect
                  </IonItem>
                  </IonItem>
                </IonList>
              </IonContent>
              </IonContent>
            </IonPopover>
          </IonButtons>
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
    </>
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
    </>
  );
};

export default Header;
