import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonPage,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonSegmentContent,
  IonSegmentView,
  IonText,
  IonTitle,
  IonToggle,
  IonToolbar,
  useIonToast,
  useIonRouter
} from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import './Home.css';
import { addOutline } from 'ionicons/icons';
import Header from '@components/header/Header';
import { OwnedRoomResponse, RoomSummary, SpotifySession } from '@dto';
import { useAuth } from '@context/AuthContext';
import { useHistory, useLocation } from 'react-router-dom';
import { createRoom, getOwnedRoom, getRooms } from '@services/Room.service';

const SPOTIFY_SESSION_STORAGE_KEY = 'spotify_oauth_session';
const SPOTIFY_CONNECTION_REQUIRED_MESSAGE =
  'Connect your Spotify account in User Settings before creating or joining your room.';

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

const Home: React.FC = () => {
  const router = useIonRouter();
  const history = useHistory();
  const location = useLocation();
  const [presentToast] = useIonToast();
  const { user } = useAuth();
  const userId = user?.id;
  const [ownedRoom, setOwnedRoom] = useState<RoomSummary | null>(null);
  const [availableRooms, setAvailableRooms] = useState<RoomSummary[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomIsPublic, setNewRoomIsPublic] = useState(true);
  const [isLoadingOwnedRoom, setIsLoadingOwnedRoom] = useState(true);
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [ownedRoomError, setOwnedRoomError] = useState('');
  const [roomsError, setRoomsError] = useState('');
  const [createRoomError, setCreateRoomError] = useState('');
  const [roomSearchTerm, setRoomSearchTerm] = useState('');

  const joinableRooms = useMemo(() => {
    if (!ownedRoom) {
      return availableRooms;
    }

    return availableRooms.filter((room) => room.id !== ownedRoom.id);
  }, [availableRooms, ownedRoom]);

  const filteredRooms = useMemo(() => {
    const normalizedSearch = roomSearchTerm.trim().toLowerCase();

    if (!normalizedSearch) {
      return joinableRooms;
    }

    return joinableRooms.filter((room) =>
      room.name.toLowerCase().includes(normalizedSearch)
    );
  }, [joinableRooms, roomSearchTerm]);

  const goToRoom = (roomId: number) => {
    router.push(`/room/${roomId}`, 'forward');
  };

  const openSpotifyConnectionModal = () => {
    const searchParams = new URLSearchParams(location.search);
    searchParams.set('modal', 'user-settings');

    history.replace({
      pathname: location.pathname,
      search: `?${searchParams.toString()}`,
      hash: location.hash
    });
  };

  const presentSpotifyConnectionRequiredToast = () => {
    presentToast({
      message: SPOTIFY_CONNECTION_REQUIRED_MESSAGE,
      duration: 2400,
      color: 'warning',
      position: 'bottom'
    });
  };

  const canUseOwnRoomActions = () => {
    if (readStoredSpotifySession()) {
      return true;
    }

    presentSpotifyConnectionRequiredToast();
    openSpotifyConnectionModal();
    return false;
  };

  useEffect(() => {
    if (!userId) {
      setOwnedRoom(null);
      setAvailableRooms([]);
      setIsLoadingOwnedRoom(false);
      setIsLoadingRooms(false);
      return;
    }

    const fetchOwnedRoom = async () => {
      setIsLoadingOwnedRoom(true);
      setOwnedRoomError('');

      try {
        const room: OwnedRoomResponse = await getOwnedRoom(userId);
        if (!room.roomId || !room.name) {
          setOwnedRoom(null);
          return;
        }

        setOwnedRoom({
          id: room.roomId,
          name: room.name
        });
      } catch (error) {
        console.error(error);
        setOwnedRoom(null);
        setOwnedRoomError('Unable to load your room right now.');
      } finally {
        setIsLoadingOwnedRoom(false);
      }
    };

    const fetchRooms = async () => {
      setIsLoadingRooms(true);
      setRoomsError('');

      try {
        const rooms: RoomSummary[] = await getRooms(userId);
        setAvailableRooms(rooms);
      } catch (error) {
        console.error(error);
        setAvailableRooms([]);
        setRoomsError('Unable to load available rooms right now.');
      } finally {
        setIsLoadingRooms(false);
      }
    };

    void Promise.all([fetchOwnedRoom(), fetchRooms()]);
  }, [userId]);

  const handleMyRoomCardClick = () => {
    if (!canUseOwnRoomActions()) {
      return;
    }

    if (ownedRoom) {
      goToRoom(ownedRoom.id);
      return;
    }

    setCreateRoomError('');
    setIsCreateModalOpen(true);
  };

  const handleCreateRoom = async () => {
    if (!userId) {
      setCreateRoomError('You need to be logged in to create a room.');
      return;
    }

    const spotifySession = readStoredSpotifySession();

    if (!spotifySession) {
      setCreateRoomError('Connect your Spotify account before creating a room.');
      presentSpotifyConnectionRequiredToast();
      setIsCreateModalOpen(false);
      openSpotifyConnectionModal();
      return;
    }

    const trimmedName = newRoomName.trim();

    if (!trimmedName) {
      setCreateRoomError('Please enter a room name.');
      return;
    }

    setIsCreatingRoom(true);
    setCreateRoomError('');

    try {
      const room: RoomSummary = await createRoom({
        name: trimmedName,
        ownerId: userId,
        isPublic: newRoomIsPublic,
        spotifySession
      });

      setOwnedRoom(room);
      setNewRoomName('');
      setNewRoomIsPublic(true);
      setIsCreateModalOpen(false);
      goToRoom(room.id);
    } catch (error) {
      console.error(error);
      setCreateRoomError('Unable to create the room right now.');
    } finally {
      setIsCreatingRoom(false);
    }
  };

  return (
    <IonPage>
      <Header/>
      <IonContent fullscreen className="ion-padding">
        <div className='home-container'>
          <div className='left-home-container'>
            <IonCard>
              <IonCardHeader>
                <IonCardTitle>My Room</IonCardTitle>
              </IonCardHeader>
              <IonCardContent>
                {isLoadingOwnedRoom && 'Checking your room configuration...'}
                {!!ownedRoomError && (
                  <IonText color="danger">
                    <p className='home-message'>{ownedRoomError}</p>
                  </IonText>
                )}
                {!isLoadingOwnedRoom && !ownedRoomError && (
                  <div className='room-card-shell'>
                    <div
                      role="button"
                      tabIndex={0}
                      className='room-card-action'
                      onClick={handleMyRoomCardClick}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          handleMyRoomCardClick();
                        }
                      }}
                    >
                      <div className='room-card-action-copy'>
                        <span className='room-card-action-title'>
                          {ownedRoom ? ownedRoom.name : 'Create a room'}
                        </span>
                        <span className='room-card-action-subtitle'>
                          {ownedRoom
                            ? 'Jump into your shared queue.'
                            : 'No room configured, click to create one.'}
                        </span>
                      </div>
                      <div className='room-card-action-cta'>
                        {ownedRoom ? (
                          <span className='room-status-inline'>
                            <span className='room-status-led' />
                            <span>Online</span>
                          </span>
                        ) : (
                          <IonIcon icon={addOutline} className='room-card-action-icon' />
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </IonCardContent>
            </IonCard>
            <IonCard>
              <IonCardHeader>
                <IonCardTitle>
                  <div className='playlist-card-header'>
                    Playlist colaboration
                    <IonButton color='dark'>
                      <IonIcon icon={addOutline} />
                    </IonButton>
                  </div>
                </IonCardTitle>
              </IonCardHeader>
              <IonCardContent>
                    <IonList>
                      <IonItem>
                        <IonLabel>Pokémon Yellow</IonLabel>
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
              </IonCardContent>
            </IonCard>
          </div>
          <div className='right-home-container'>
            <IonCard>
                <IonCardHeader>
                  <IonCardTitle>Search</IonCardTitle>
                  <IonCardSubtitle>Search for public rooms and collaborative playlists</IonCardSubtitle>
                </IonCardHeader>
                <div className='separator'></div>
                <IonSegment value="first">
                  <IonSegmentButton value="first" contentId="first">
                    <IonLabel>Rooms</IonLabel>
                  </IonSegmentButton>
                  <IonSegmentButton value="second" contentId="second">
                    <IonLabel>Playlists</IonLabel>
                  </IonSegmentButton>
                </IonSegment>
                <IonSegmentView>
                  <IonSegmentContent id="first">
                    <IonSearchbar
                      value={roomSearchTerm}
                      onIonInput={(event) => setRoomSearchTerm(event.detail.value ?? '')}
                    ></IonSearchbar>
                    {isLoadingRooms && <p className='home-message'>Loading available rooms...</p>}
                    {!isLoadingRooms && !!roomsError && (
                      <IonText color="danger">
                        <p className='home-message'>{roomsError}</p>
                      </IonText>
                    )}
                    {!isLoadingRooms && !roomsError && filteredRooms.length === 0 && (
                      <p className='home-message'>
                        {joinableRooms.length === 0
                          ? 'There are no available rooms yet.'
                          : 'No rooms match your search.'}
                      </p>
                    )}
                    {!isLoadingRooms && !roomsError && filteredRooms.length > 0 && (
                      <IonList>
                        {filteredRooms.map((room) => (
                          <IonItem
                            key={room.id}
                            button={true}
                            onClick={() => goToRoom(room.id)}
                          >
                            <IonLabel>
                              <h2>{room.name}</h2>
                              {room.owner?.name && <p>Owner: {room.owner.name}</p>}
                            </IonLabel>
                          </IonItem>
                        ))}
                      </IonList>
                    )}
                  </IonSegmentContent>
                  <IonSegmentContent id="second">
                    <IonSearchbar></IonSearchbar>
                    <IonList>
                      <IonItem>
                        <IonLabel>Pokémon Yellow</IonLabel>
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
                  </IonSegmentContent>
                </IonSegmentView>
            </IonCard>
          </div>
        </div>
        <IonModal
          isOpen={isCreateModalOpen}
          onDidDismiss={() => setIsCreateModalOpen(false)}
          initialBreakpoint={0.5} 
          breakpoints={[0.5, 0.75, 1]}
        >
          <IonHeader>
              <IonToolbar>
                <IonTitle>Create Room</IonTitle>
                <IonButtons slot="end">
                    <IonButton onClick={() => setIsCreateModalOpen(false)}>Close</IonButton>
                </IonButtons>
              </IonToolbar>
          </IonHeader>
          <IonContent className='ion-padding'>
            <IonCard className='ion-margin'>
              <IonCardContent>
                <IonInput
                  label="Room name"
                  labelPlacement="stacked"
                  placeholder="Enter a room name"
                  value={newRoomName}
                  onIonInput={(event) => setNewRoomName(event.detail.value ?? '')}
                />
                <IonItem lines="none" className="ion-no-padding">
                  <IonToggle
                    checked={newRoomIsPublic}
                    onIonChange={(event) => setNewRoomIsPublic(event.detail.checked)}
                  >
                    Public room
                  </IonToggle>
                </IonItem>
                {!!createRoomError && (
                  <IonText color="danger">
                    <p className='home-message'>{createRoomError}</p>
                  </IonText>
                )}
                <div className='create-room-button'>
                  <IonButton onClick={handleCreateRoom} disabled={isCreatingRoom}>
                    {isCreatingRoom ? 'Creating...' : 'Create'}
                  </IonButton>
                </div>
              </IonCardContent>
            </IonCard>
          </IonContent>
        </IonModal>
      </IonContent>
    </IonPage>
  );
};

export default Home;
