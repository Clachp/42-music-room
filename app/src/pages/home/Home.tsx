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
  useIonRouter,
  useIonViewWillEnter,
} from '@ionic/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import './Home.css';
import { addCircleOutline, addOutline, checkmarkCircleOutline, personCircleOutline, timeOutline } from 'ionicons/icons';
import Header from '@components/header/Header';
import { OwnedRoomResponse, RoomSummary } from '@dto';
import { useAuth } from '@context/AuthContext';
import { useSpotifySession } from '@context/SpotifySessionContext';
import { useHistory, useLocation } from 'react-router-dom';
import { createRoom, getOwnedRoom, getRooms } from '@services/Room.service';
import { createPlaylist, listPlaylists, type Playlist } from '@services/Playlist.service';
import { getUsers, type UserSummary } from '@services/User.service';
import { listFriendships, openFriendshipStream, sendFriendRequest, type Friendship, type FriendshipStatus } from '@services/Friendship.service';
import { getErrorMessage } from '@services/apiFetch';

const SPOTIFY_CONNECTION_REQUIRED_MESSAGE =
  'Connect your Spotify account in User Settings before creating or joining your room.';

const Home: React.FC = () => {
  const router = useIonRouter();
  const history = useHistory();
  const location = useLocation();
  const [presentToast] = useIonToast();
  const { user } = useAuth();
  const userId = user?.id;
  const { spotifySession } = useSpotifySession();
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
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(true);
  const [playlistsError, setPlaylistsError] = useState('');
  const [playlistSearchTerm, setPlaylistSearchTerm] = useState('');
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [usersError, setUsersError] = useState('');
  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [isLoadingFriendships, setIsLoadingFriendships] = useState(true);
  const [friendshipsError, setFriendshipsError] = useState('');
  const [pendingFriendRequestUserIds, setPendingFriendRequestUserIds] = useState<Set<string>>(new Set());
  const [activeSearchSegment, setActiveSearchSegment] = useState<'first' | 'second' | 'third'>('first');
  const [isCreatePlaylistModalOpen, setIsCreatePlaylistModalOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [createPlaylistError, setCreatePlaylistError] = useState('');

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

  const myPlaylists = useMemo(
    () => playlists.filter((playlist) => playlist.ownerId === userId || playlist.members.some((member) => member.userId === userId)),
    [playlists, userId]
  );

  const discoverablePlaylists = useMemo(
    () => playlists.filter((playlist) => playlist.ownerId !== userId),
    [playlists, userId]
  );

  const filteredPlaylists = useMemo(() => {
    const normalizedSearch = playlistSearchTerm.trim().toLowerCase();

    if (!normalizedSearch) {
      return discoverablePlaylists;
    }

    return discoverablePlaylists.filter((playlist) =>
      playlist.name.toLowerCase().includes(normalizedSearch)
    );
  }, [discoverablePlaylists, playlistSearchTerm]);

  const otherUsers = useMemo(
    () => users.filter((otherUser) => otherUser.id !== userId),
    [users, userId]
  );

  const filteredUsers = useMemo(() => {
    const normalizedSearch = userSearchTerm.trim().toLowerCase();

    if (!normalizedSearch) {
      return otherUsers;
    }

    return otherUsers.filter((otherUser) =>
      otherUser.name?.toLowerCase().includes(normalizedSearch) ||
      otherUser.email.toLowerCase().includes(normalizedSearch)
    );
  }, [otherUsers, userSearchTerm]);

  const friendStatusByUserId = useMemo(() => {
    const statusByUserId = new Map<string, FriendshipStatus>();

    for (const friendship of friendships) {
      const otherUserId = friendship.requesterId === userId ? friendship.addresseeId : friendship.requesterId;
      statusByUserId.set(otherUserId, friendship.status);
    }

    return statusByUserId;
  }, [friendships, userId]);

  const acceptedFriends = useMemo(
    () =>
      friendships
        .filter((friendship) => friendship.status === 'ACCEPTED')
        .map((friendship) => (friendship.requesterId === userId ? friendship.addressee : friendship.requester)),
    [friendships, userId]
  );

  const goToRoom = (roomId: number) => {
    router.push(`/room/${roomId}`, 'forward');
  };

  const goToPlaylist = (playlistId: number) => {
    router.push(`/playlist/${playlistId}`, 'forward');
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
    if (spotifySession) {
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
        const room: OwnedRoomResponse = await getOwnedRoom();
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
        const rooms: RoomSummary[] = await getRooms();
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

  const fetchPlaylists = useCallback(async () => {
    if (!userId) {
      setPlaylists([]);
      setIsLoadingPlaylists(false);
      return;
    }

    setIsLoadingPlaylists(true);
    setPlaylistsError('');

    try {
      const { playlists: fetchedPlaylists } = await listPlaylists();
      setPlaylists(fetchedPlaylists);
    } catch (error) {
      console.error(error);
      setPlaylists([]);
      setPlaylistsError('Unable to load playlists right now.');
    } finally {
      setIsLoadingPlaylists(false);
    }
  }, [userId]);

  useEffect(() => {
    void fetchPlaylists();
  }, [fetchPlaylists]);

  useIonViewWillEnter(() => {
    void fetchPlaylists();
  });

  const fetchUsers = useCallback(async () => {
    if (!userId) {
      setUsers([]);
      setIsLoadingUsers(false);
      return;
    }

    setIsLoadingUsers(true);
    setUsersError('');

    try {
      const fetchedUsers = await getUsers();
      setUsers(fetchedUsers);
    } catch (error) {
      console.error(error);
      setUsers([]);
      setUsersError('Unable to load users right now.');
    } finally {
      setIsLoadingUsers(false);
    }
  }, [userId]);

  useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  useIonViewWillEnter(() => {
    void fetchUsers();
  });

  const fetchFriendships = useCallback(async () => {
    if (!userId) {
      setFriendships([]);
      setIsLoadingFriendships(false);
      return;
    }

    setIsLoadingFriendships(true);
    setFriendshipsError('');

    try {
      const { friendships: fetchedFriendships } = await listFriendships();
      setFriendships(fetchedFriendships);
    } catch (error) {
      console.error(error);
      setFriendships([]);
      setFriendshipsError('Unable to load friends right now.');
    } finally {
      setIsLoadingFriendships(false);
    }
  }, [userId]);

  useEffect(() => {
    void fetchFriendships();
  }, [fetchFriendships]);

  useIonViewWillEnter(() => {
    void fetchFriendships();
  });

  useEffect(() => {
    if (!userId) {
      return;
    }

    const closeStream = openFriendshipStream((event) => {
      setFriendships((current) => {
        const index = current.findIndex((friendship) => friendship.id === event.friendship.id);

        if (index === -1) {
          return [event.friendship, ...current];
        }

        const next = [...current];
        next[index] = event.friendship;
        return next;
      });
    });

    return closeStream;
  }, [userId]);

  const handleSendFriendRequest = async (otherUser: UserSummary) => {
    setPendingFriendRequestUserIds((current) => new Set(current).add(otherUser.id));

    try {
      const friendship = await sendFriendRequest(otherUser.id);
      setFriendships((current) => [friendship, ...current]);
      presentToast({
        message: `Friend request sent to ${otherUser.name ?? otherUser.email}.`,
        duration: 2400,
        color: 'success',
        position: 'bottom'
      });
    } catch (error) {
      presentToast({
        message: getErrorMessage(error, `Unable to send a friend request to ${otherUser.name ?? otherUser.email}.`),
        duration: 2400,
        color: 'danger',
        position: 'bottom'
      });
    } finally {
      setPendingFriendRequestUserIds((current) => {
        const next = new Set(current);
        next.delete(otherUser.id);
        return next;
      });
    }
  };

  const goToProfile = (profileUserId: string) => {
    router.push(`/profile/${profileUserId}`, 'forward');
  };

  const handleCreatePlaylist = async () => {
    const trimmedName = newPlaylistName.trim();

    if (!trimmedName) {
      setCreatePlaylistError('Please enter a playlist name.');
      return;
    }

    setIsCreatingPlaylist(true);
    setCreatePlaylistError('');

    try {
      const playlist = await createPlaylist(trimmedName, true);
      setPlaylists((current) => [playlist, ...current]);
      setNewPlaylistName('');
      setIsCreatePlaylistModalOpen(false);
      goToPlaylist(playlist.id);
    } catch (error) {
      setCreatePlaylistError(getErrorMessage(error, 'Unable to create the playlist right now.'));
    } finally {
      setIsCreatingPlaylist(false);
    }
  };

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
      <Header />
      <IonContent fullscreen className="ion-padding">
        <div className='home-container'>
          <div className='top-home-container'>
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
                        {spotifySession ? (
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
          </div>
          <div className='bottom-home-container'>
            <div className='left-home-container'>
              <IonCard className='stretch-card'>
                <IonCardHeader>
                  <IonCardTitle>
                    <div className='playlist-card-header'>
                      Your Friends
                    </div>
                  </IonCardTitle>
                </IonCardHeader>
                <IonCardContent>
                  {isLoadingFriendships && <p className='home-message'>Loading your friends...</p>}
                  {!isLoadingFriendships && !!friendshipsError && (
                    <IonText color="danger">
                      <p className='home-message'>{friendshipsError}</p>
                    </IonText>
                  )}
                  {!isLoadingFriendships && !friendshipsError && acceptedFriends.length === 0 && (
                    <p className='home-message'>No friends yet, add some from the Users tab.</p>
                  )}
                  {!isLoadingFriendships && !friendshipsError && acceptedFriends.length > 0 && (
                    <IonList>
                      {acceptedFriends.map((friend) => (
                        <IonItem key={friend.id}>
                          <IonLabel>
                            <h2>{friend.name ?? friend.email}</h2>
                            {friend.name && <p>{friend.email}</p>}
                          </IonLabel>
                          <IonButton
                            shape="round"
                            color="primary"
                            fill="clear"
                            title="View Profile"
                            onClick={() => goToProfile(friend.id)}
                          >
                            <IonIcon size='large' icon={personCircleOutline} slot="icon-only"></IonIcon>
                          </IonButton>
                        </IonItem>
                      ))}
                    </IonList>
                  )}
                </IonCardContent>
              </IonCard>

              <IonCard className='stretch-card'>
                <IonCardHeader>
                  <IonCardTitle>
                    <div className='playlist-card-header'>
                      Your collaborative Playlists
                      <IonButton color='dark' onClick={() => { setCreatePlaylistError(''); setIsCreatePlaylistModalOpen(true); }}>
                        <IonIcon icon={addOutline} />
                      </IonButton>
                    </div>
                  </IonCardTitle>
                </IonCardHeader>
                <IonCardContent>
                  {isLoadingPlaylists && <p className='home-message'>Loading your playlists...</p>}
                  {!isLoadingPlaylists && !!playlistsError && (
                    <IonText color="danger">
                      <p className='home-message'>{playlistsError}</p>
                    </IonText>
                  )}
                  {!isLoadingPlaylists && !playlistsError && myPlaylists.length === 0 && (
                    <p className='home-message'>No playlists yet, create one with the + button.</p>
                  )}
                  {!isLoadingPlaylists && !playlistsError && myPlaylists.length > 0 && (
                    <IonList>
                      {myPlaylists.map((playlist) => (
                        <IonItem key={playlist.id} button={true} onClick={() => goToPlaylist(playlist.id)}>
                          <IonLabel>{playlist.name}</IonLabel>
                        </IonItem>
                      ))}
                    </IonList>
                  )}
                </IonCardContent>
              </IonCard>
            </div>
            <div className='right-home-container'>
              <IonCard className='stretch-card'>
                <IonCardHeader>
                  <IonCardTitle>Search</IonCardTitle>
                  <IonCardSubtitle>Search for public rooms and collaborative playlists</IonCardSubtitle>
                </IonCardHeader>
                <div className='separator'></div>
                <IonSegment
                  value={activeSearchSegment}
                  onIonChange={(event) =>
                    setActiveSearchSegment((event.detail.value as 'first' | 'second' | 'third') ?? 'first')
                  }
                >
                  <IonSegmentButton value="first" contentId="first">
                    <IonLabel>Rooms</IonLabel>
                  </IonSegmentButton>
                  <IonSegmentButton value="second" contentId="second">
                    <IonLabel>Playlists</IonLabel>
                  </IonSegmentButton>
                  <IonSegmentButton value="third" contentId="third">
                    <IonLabel>Users</IonLabel>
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
                    <IonSearchbar
                      value={playlistSearchTerm}
                      onIonInput={(event) => setPlaylistSearchTerm(event.detail.value ?? '')}
                    ></IonSearchbar>
                    {isLoadingPlaylists && <p className='home-message'>Loading playlists...</p>}
                    {!isLoadingPlaylists && !!playlistsError && (
                      <IonText color="danger">
                        <p className='home-message'>{playlistsError}</p>
                      </IonText>
                    )}
                    {!isLoadingPlaylists && !playlistsError && filteredPlaylists.length === 0 && (
                      <p className='home-message'>
                        {discoverablePlaylists.length === 0
                          ? 'There are no available playlists yet.'
                          : 'No playlists match your search.'}
                      </p>
                    )}
                    {!isLoadingPlaylists && !playlistsError && filteredPlaylists.length > 0 && (
                      <IonList>
                        {filteredPlaylists.map((playlist) => (
                          <IonItem
                            key={playlist.id}
                            button={true}
                            onClick={() => goToPlaylist(playlist.id)}
                          >
                            <IonLabel>
                              <h2>{playlist.name}</h2>
                              {playlist.owner?.name && <p>Owner: {playlist.owner.name}</p>}
                            </IonLabel>
                          </IonItem>
                        ))}
                      </IonList>
                    )}
                  </IonSegmentContent>
                  <IonSegmentContent id="third">
                    <IonSearchbar
                      value={userSearchTerm}
                      onIonInput={(event) => setUserSearchTerm(event.detail.value ?? '')}
                    ></IonSearchbar>
                    {isLoadingUsers && <p className='home-message'>Loading users...</p>}
                    {!isLoadingUsers && !!usersError && (
                      <IonText color="danger">
                        <p className='home-message'>{usersError}</p>
                      </IonText>
                    )}
                    {!isLoadingUsers && !usersError && filteredUsers.length === 0 && (
                      <p className='home-message'>
                        {otherUsers.length === 0
                          ? 'There are no other users yet.'
                          : 'No users match your search.'}
                      </p>
                    )}
                    {!isLoadingUsers && !usersError && filteredUsers.length > 0 && (
                      <IonList>
                        {filteredUsers.map((otherUser) => {
                          const friendStatus = friendStatusByUserId.get(otherUser.id);
                          const isSendingFriendRequest = pendingFriendRequestUserIds.has(otherUser.id);

                          return (
                            <IonItem key={otherUser.id}>
                              <IonLabel>
                                <h2>{otherUser.name ?? otherUser.email}</h2>
                                {otherUser.name && <p>{otherUser.email}</p>}
                              </IonLabel>
                              <IonButton
                                shape="round"
                                color="primary"
                                fill="clear"
                                title="View Profile"
                                onClick={() => goToProfile(otherUser.id)}
                              >
                                <IonIcon size='large' icon={personCircleOutline} slot="icon-only"></IonIcon>
                              </IonButton>
                              {friendStatus === 'ACCEPTED' && (
                                <span title="You are friends">
                                  <IonButton shape="round" color="success" fill="clear" disabled>
                                    <IonIcon size='large' icon={checkmarkCircleOutline} slot="icon-only"></IonIcon>
                                  </IonButton>
                                </span>
                              )}
                              {friendStatus === 'PENDING' && (
                                <span title="Friend request pending">
                                  <IonButton shape="round" color="medium" fill="clear" disabled>
                                    <IonIcon size='large' icon={timeOutline} slot="icon-only"></IonIcon>
                                  </IonButton>
                                </span>
                              )}
                              {!friendStatus && (
                                <IonButton
                                  shape="round"
                                  color="primary"
                                  fill="clear"
                                  disabled={isSendingFriendRequest}
                                  title="Send Friend request"
                                  onClick={() => void handleSendFriendRequest(otherUser)}
                                >
                                  <IonIcon size='large' icon={addCircleOutline} slot="icon-only"></IonIcon>
                                </IonButton>
                              )}
                            </IonItem>
                          );
                        })}
                      </IonList>
                    )}
                  </IonSegmentContent>
                </IonSegmentView>
              </IonCard>
            </div>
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

        <IonModal
          isOpen={isCreatePlaylistModalOpen}
          onDidDismiss={() => setIsCreatePlaylistModalOpen(false)}
          initialBreakpoint={0.5}
          breakpoints={[0.5, 0.75, 1]}
        >
          <IonHeader>
            <IonToolbar>
              <IonTitle>Create Playlist</IonTitle>
              <IonButtons slot="end">
                <IonButton onClick={() => setIsCreatePlaylistModalOpen(false)}>Close</IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent className='ion-padding'>
            <IonCard className='ion-margin'>
              <IonCardContent>
                <IonInput
                  label="Playlist name"
                  labelPlacement="stacked"
                  placeholder="Enter a playlist name"
                  value={newPlaylistName}
                  onIonInput={(event) => setNewPlaylistName(event.detail.value ?? '')}
                />
                {!!createPlaylistError && (
                  <IonText color="danger">
                    <p className='home-message'>{createPlaylistError}</p>
                  </IonText>
                )}
                <div className='playlist-modal-submit-button'>
                  <IonButton onClick={() => void handleCreatePlaylist()} disabled={isCreatingPlaylist}>
                    {isCreatingPlaylist ? 'Creating...' : 'Create'}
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
