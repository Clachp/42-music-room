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
  IonToolbar,
  useIonRouter
} from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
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
  IonToolbar,
  useIonRouter
} from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import './Home.css';
import { addOutline } from 'ionicons/icons';
import Header from '@components/header/Header';
import { OwnedRoomResponse, RoomSummary } from '@dto';

const API_BASE_URL = 'http://localhost:4000';
const USER_ID = "2093e622-2789-4832-8611-65cf4850d26e";

const Home: React.FC = () => {
  const router = useIonRouter();
  const [ownedRoom, setOwnedRoom] = useState<RoomSummary | null>(null);
  const [availableRooms, setAvailableRooms] = useState<RoomSummary[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [isLoadingOwnedRoom, setIsLoadingOwnedRoom] = useState(true);
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [ownedRoomError, setOwnedRoomError] = useState('');
  const [roomsError, setRoomsError] = useState('');
  const [createRoomError, setCreateRoomError] = useState('');
  const [roomSearchTerm, setRoomSearchTerm] = useState('');

  const filteredRooms = useMemo(() => {
    const normalizedSearch = roomSearchTerm.trim().toLowerCase();

    if (!normalizedSearch) {
      return availableRooms;
    }

    return availableRooms.filter((room) =>
      room.name.toLowerCase().includes(normalizedSearch)
    );
  }, [availableRooms, roomSearchTerm]);
  const router = useIonRouter();
  const [ownedRoom, setOwnedRoom] = useState<RoomSummary | null>(null);
  const [availableRooms, setAvailableRooms] = useState<RoomSummary[]>([]);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [isLoadingOwnedRoom, setIsLoadingOwnedRoom] = useState(true);
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [ownedRoomError, setOwnedRoomError] = useState('');
  const [roomsError, setRoomsError] = useState('');
  const [createRoomError, setCreateRoomError] = useState('');
  const [roomSearchTerm, setRoomSearchTerm] = useState('');

  const filteredRooms = useMemo(() => {
    const normalizedSearch = roomSearchTerm.trim().toLowerCase();

    if (!normalizedSearch) {
      return availableRooms;
    }

    return availableRooms.filter((room) =>
      room.name.toLowerCase().includes(normalizedSearch)
    );
  }, [availableRooms, roomSearchTerm]);

  const goToRoom = (roomId: number) => {
    router.push(`/room/${roomId}`, 'forward');
  };

  useEffect(() => {
    const fetchOwnedRoom = async () => {
      setIsLoadingOwnedRoom(true);
      setOwnedRoomError('');

      try {
        const response = await fetch(`${API_BASE_URL}/room?userId=${USER_ID}`);

        if (!response.ok) {
          throw new Error('Failed to fetch owned room.');
        }

        const room: OwnedRoomResponse = await response.json();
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
        const response = await fetch(`${API_BASE_URL}/rooms?userId=${USER_ID}`);

        if (!response.ok) {
          throw new Error('Failed to fetch rooms.');
        }

        const rooms: RoomSummary[] = await response.json();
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
  }, []);

  const handleMyRoomCardClick = () => {
    if (ownedRoom) {
      goToRoom(ownedRoom.id);
      return;
    }

    setCreateRoomError('');
    setIsCreateModalOpen(true);
  };

  const handleCreateRoom = async () => {
    const trimmedName = newRoomName.trim();

    if (!trimmedName) {
      setCreateRoomError('Please enter a room name.');
      return;
    }

    setIsCreatingRoom(true);
    setCreateRoomError('');

    try {
      const response = await fetch(`${API_BASE_URL}/room`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: trimmedName,
          ownerId: USER_ID
        })
      });

      if (!response.ok) {
        throw new Error('Failed to create room.');
      }

      const room: RoomSummary = await response.json();

      setOwnedRoom(room);
      setAvailableRooms((currentRooms) => {
        const roomAlreadyListed = currentRooms.some(
          (currentRoom) => currentRoom.id === room.id
        );

        return roomAlreadyListed ? currentRooms : [room, ...currentRooms];
      });
      setNewRoomName('');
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
                        {availableRooms.length === 0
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
                        {availableRooms.length === 0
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
