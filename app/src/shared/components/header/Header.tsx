import {
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonPopover,
  IonTitle,
  IonToolbar
} from '@ionic/react';
import { checkmarkCircleOutline, closeCircleOutline, peopleCircleOutline, personCircleOutline, searchOutline } from 'ionicons/icons';
import { useCallback, useEffect, useState } from 'react';
import { useHistory, useLocation } from 'react-router-dom';
import type { MouseEvent as ReactMouseEvent } from 'react';

import { SpotifySession } from '@dto';
import "./Header.css";
import { useAuth } from '@context/AuthContext';
import SettingsModal from '../setting-modal/SettingsModal';
import { useSpotifySession } from '@/context/SpotifySessionContext';
import { disconnectSpotifyAccount } from '@services/Oauth.service';
import { listFriendships, openFriendshipStream, respondFriendRequest, type Friendship } from '@services/Friendship.service';

const USER_SETTINGS_MODAL = 'user-settings';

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

type HeaderProps = {
  backHref?: string;
  showBackButton?: boolean;
  title?: string;
  /** Shows a search icon button, used on narrow screens where search moves to its own page. */
  showSearchButton?: boolean;
  onSearchClick?: () => void;
};

const Header: React.FC<HeaderProps> = ({
  backHref = '/home',
  showBackButton = false,
  title = 'Music Room',
  showSearchButton = false,
  onSearchClick
}) => {
  const history = useHistory();
  const location = useLocation();

  const { spotifySession, authError, setAuthError, connectSpotifySession, disconnectSpotifySession } = useSpotifySession();

  const [isUserSettingsModalOpen, setIsUserSettingsModalOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuEvent, setUserMenuEvent] = useState<Event | undefined>(undefined);
  const [receivedFriendRequests, setReceivedFriendRequests] = useState<Friendship[]>([]);
  const [isFriendRequestsModalOpen, setIsFriendRequestsModalOpen] = useState(false);
  const { user } = useAuth();
  const userId = user?.id;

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
      connectSpotifySession(nextSession);
      setIsUserSettingsModalOpen(true);
      shouldCleanupUrl = true;
    }

    if (spotifyResult === 'error') {
      disconnectSpotifySession();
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
    disconnectSpotifySession();
    setAuthError('');

    void disconnectSpotifyAccount().catch((error) => {
      console.error(error);
    });
  };

  const openUserMenu = (event: ReactMouseEvent<HTMLIonButtonElement>) => {
    setUserMenuEvent(event.nativeEvent);
    setIsUserMenuOpen(true);
  };

  const closeUserMenu = (event?: CustomEvent<{ role?: string }>) => {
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

  const fetchReceivedFriendRequests = useCallback(async () => {
    if (!userId) {
      setReceivedFriendRequests([]);
      return;
    }

    try {
      const { friendships } = await listFriendships();
      setReceivedFriendRequests(
        friendships.filter((friendship) => friendship.addresseeId === userId && friendship.status === 'PENDING')
      );
    } catch (error) {
      console.error(error);
    }
  }, [userId]);

  useEffect(() => {
    void fetchReceivedFriendRequests();
  }, [fetchReceivedFriendRequests]);

  useEffect(() => {
    if (!userId) return;

    const closeStream = openFriendshipStream((event) => {
      if (event.type === 'request' && event.friendship.addresseeId === userId) {
        setReceivedFriendRequests((current) =>
          current.some((request) => request.id === event.friendship.id)
            ? current
            : [event.friendship, ...current]
        );
      }

      if (event.type === 'response') {
        setReceivedFriendRequests((current) => current.filter((request) => request.id !== event.friendship.id));
      }
    });

    return closeStream;
  }, [userId]);

  const handleRespondFriendRequest = async (friendshipId: number, accept: boolean) => {
    setReceivedFriendRequests((current) => current.filter((request) => request.id !== friendshipId));

    try {
      await respondFriendRequest(friendshipId, accept);
    } catch (error) {
      console.error(error);
      void fetchReceivedFriendRequests();
    }
  };

  return (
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
            {showSearchButton && (
              <IonButton onClick={onSearchClick} title="Search">
                <IonIcon size='large' icon={searchOutline} slot="icon-only" />
              </IonButton>
            )}
            <IonButton onClick={openUserMenu}>
              <IonIcon size='large' icon={personCircleOutline} />
            </IonButton>
            {receivedFriendRequests.length > 0 && (
              <IonButton className="notification-button" onClick={() => setIsFriendRequestsModalOpen(true)}>
                <IonIcon size='large' icon={peopleCircleOutline} />
                <IonBadge color="danger" className="notification-badge">
                  {receivedFriendRequests.length}
                </IonBadge>
              </IonButton>
            )}
            <IonPopover
              event={userMenuEvent}
              isOpen={isUserMenuOpen}
              onDidDismiss={closeUserMenu}
              dismissOnSelect={true}
            >
              <IonContent>
                <IonList>
                  <IonItem button={true} onClick={openUserSettingsModal}>
                    User Settings
                  </IonItem>
                  <IonItem button={true} onClick={handleLogout}>
                    Disconnect
                  </IonItem>
                </IonList>
              </IonContent>
            </IonPopover>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <SettingsModal
        isModalOpen={isUserSettingsModalOpen}
        closeModal={closeUserSettingsModal}
        spotifyAuthError={authError}
        handleDisconnectSpotify={handleDisconnectSpotify}
        spotifySession={spotifySession} />
      <IonModal
        isOpen={isFriendRequestsModalOpen}
        onDidDismiss={() => setIsFriendRequestsModalOpen(false)}
        initialBreakpoint={0.5}
        breakpoints={[0.5, 0.75, 1]}
      >
        <IonHeader>
          <IonToolbar>
            <IonTitle>Friend requests</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={() => setIsFriendRequestsModalOpen(false)}>Close</IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent className='ion-padding'>
          {receivedFriendRequests.length === 0 && <p>No friend requests.</p>}
          {receivedFriendRequests.length > 0 && (
            <IonList>
              {receivedFriendRequests.map((request) => (
                <IonItem key={request.id}>
                  <IonLabel>
                    <h2>{request.requester.name ?? request.requester.email}</h2>
                    {request.requester.name && <p>{request.requester.email}</p>}
                  </IonLabel>
                  <IonButton
                    shape="round"
                    color="success"
                    fill="clear"
                    title="Accept"
                    onClick={() => void handleRespondFriendRequest(request.id, true)}
                  >
                    <IonIcon size='large' icon={checkmarkCircleOutline} slot="icon-only"></IonIcon>
                  </IonButton>
                  <IonButton
                    shape="round"
                    color="danger"
                    fill="clear"
                    title="Decline"
                    onClick={() => void handleRespondFriendRequest(request.id, false)}
                  >
                    <IonIcon size='large' icon={closeCircleOutline} slot="icon-only"></IonIcon>
                  </IonButton>
                </IonItem>
              ))}
            </IonList>
          )}
        </IonContent>
      </IonModal>
    </>
  );
};

export default Header;
