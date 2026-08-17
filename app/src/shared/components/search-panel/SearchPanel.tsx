import {
  IonCard,
  IonCardHeader,
  IonCardSubtitle,
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonLabel,
  IonList,
  IonModal,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonSegmentContent,
  IonSegmentView,
  IonText,
  IonTitle,
  IonToolbar,
  useIonRouter,
  useIonToast,
  useIonViewWillEnter,
} from '@ionic/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { addOutline, checkmark, time, timeOutline } from 'ionicons/icons';
import './SearchPanel.css';
import { useAuth } from '@context/AuthContext';
import { getOwnedRoom, getRooms } from '@services/Room.service';
import { listPlaylists, type Playlist } from '@services/Playlist.service';
import { getUsers, type UserSummary } from '@services/User.service';
import { listFriendships, openFriendshipStream, removeFriendship, sendFriendRequest, type Friendship, type FriendshipStatus } from '@services/Friendship.service';
import { getErrorMessage } from '@services/apiFetch';
import { OwnedRoomResponse, RoomSummary } from '@dto';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { TOUCH_MEDIA_QUERY } from '@/shared/breakpoints';

type SearchPanelProps = {
  /** Fills the height of its flex parent; used when embedded inline in the Home layout. */
  fillHeight?: boolean;
};

const SearchPanel: React.FC<SearchPanelProps> = ({ fillHeight = false }) => {
  const router = useIonRouter();
  const [presentToast] = useIonToast();
  const { user } = useAuth();
  const userId = user?.id;
  // const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const isTouch = useMediaQuery(TOUCH_MEDIA_QUERY);

  const [ownedRoomId, setOwnedRoomId] = useState<number | null>(null);
  const [availableRooms, setAvailableRooms] = useState<RoomSummary[]>([]);
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState('');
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
  const [pendingFriendRequestUserIds, setPendingFriendRequestUserIds] = useState<Set<string>>(new Set());
  const [friendToRemove, setFriendToRemove] = useState<UserSummary | null>(null);
  const [isRemovingFriend, setIsRemovingFriend] = useState(false);

  const [activeSearchSegment, setActiveSearchSegment] = useState<'first' | 'second' | 'third'>('first');

  useEffect(() => {
    if (!userId) {
      setOwnedRoomId(null);
      setAvailableRooms([]);
      setIsLoadingRooms(false);
      return;
    }

    const fetchOwnedRoom = async () => {
      try {
        const room: OwnedRoomResponse = await getOwnedRoom();
        setOwnedRoomId(room.roomId ?? null);
      } catch (error) {
        console.error(error);
        setOwnedRoomId(null);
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
      return;
    }

    try {
      const { friendships: fetchedFriendships } = await listFriendships();
      setFriendships(fetchedFriendships);
    } catch (error) {
      console.error(error);
      setFriendships([]);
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

  const joinableRooms = useMemo(() => {
    if (ownedRoomId == null) {
      return availableRooms;
    }

    return availableRooms.filter((room) => room.id !== ownedRoomId);
  }, [availableRooms, ownedRoomId]);

  const filteredRooms = useMemo(() => {
    const normalizedSearch = roomSearchTerm.trim().toLowerCase();

    if (!normalizedSearch) {
      return joinableRooms;
    }

    return joinableRooms.filter((room) =>
      room.name.toLowerCase().includes(normalizedSearch)
    );
  }, [joinableRooms, roomSearchTerm]);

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

  const friendshipByUserId = useMemo(() => {
    const friendshipByOtherUserId = new Map<string, Friendship>();

    for (const friendship of friendships) {
      const otherUserId = friendship.requesterId === userId ? friendship.addresseeId : friendship.requesterId;
      friendshipByOtherUserId.set(otherUserId, friendship);
    }

    return friendshipByOtherUserId;
  }, [friendships, userId]);

  const friendToRemoveStatus = friendToRemove ? friendStatusByUserId.get(friendToRemove.id) : undefined;

  const goToRoom = (roomId: number) => {
    (document.activeElement as HTMLElement | null)?.blur();
    router.push(`/room/${roomId}`, 'forward');
  };

  const goToPlaylist = (playlistId: number) => {
    (document.activeElement as HTMLElement | null)?.blur();
    router.push(`/playlist/${playlistId}`, 'forward');
  };

  const goToProfile = (profileUserId: string) => {
    (document.activeElement as HTMLElement | null)?.blur();
    router.push(`/profile/${profileUserId}`, 'forward');
  };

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

  const handleRemoveFriend = async () => {
    if (!friendToRemove) {
      return;
    }

    const friendship = friendshipByUserId.get(friendToRemove.id);

    if (!friendship) {
      setFriendToRemove(null);
      return;
    }

    setIsRemovingFriend(true);

    try {
      await removeFriendship(friendship.id);
      setFriendships((current) => current.filter((existing) => existing.id !== friendship.id));
      presentToast({
        message: `${friendToRemove.name ?? friendToRemove.email} has been removed from your friends.`,
        duration: 2400,
        color: 'success',
        position: 'bottom'
      });
      setFriendToRemove(null);
    } catch (error) {
      presentToast({
        message: getErrorMessage(error, 'Unable to remove this friend right now.'),
        duration: 2400,
        color: 'danger',
        position: 'bottom'
      });
    } finally {
      setIsRemovingFriend(false);
    }
  };

  return (
    <IonCard className={fillHeight ? 'stretch-card search-panel-card' : 'search-panel-card'}>
      <IonCardHeader>
        {/* <IonCardTitle>Search</IonCardTitle> */}
        <IonCardSubtitle>Search for public rooms, collaborative playlists and users</IonCardSubtitle>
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

                const label = (
                  <IonLabel>
                    <h2>{otherUser.name ?? otherUser.email}</h2>
                    {otherUser.name && <p>{otherUser.email}</p>}
                  </IonLabel>
                );

                if (friendStatus === 'ACCEPTED') {
                  return (
                    <IonItem
                      key={otherUser.id}
                      button={true}
                      onClick={() => goToProfile(otherUser.id)}
                    >
                      {label}
                      <span title="Remove friend">
                        <IonButton
                          shape="round"
                          color="success"
                          onClick={(event) => {
                            event.stopPropagation();
                            setFriendToRemove(otherUser);
                          }}
                        >
                          <IonIcon color="light" icon={checkmark} slot="icon-only"></IonIcon>
                        </IonButton>
                      </span>

                    </IonItem>
                  );
                }

                const friendActionButton = friendStatus === 'PENDING' ? (
                  <span slot='end' title="Friend request pending">
                    <IonButton shape="round" color="medium"
                    onClick={(event) => {
                            event.stopPropagation();
                            setFriendToRemove(otherUser);
                          }}>
                      <IonIcon size="large" icon={time} slot="icon-only"></IonIcon>
                    </IonButton>
                  </span>
                ) : (
                  <IonButton
                    shape="round"
                    color="primary"
                    disabled={isSendingFriendRequest}
                    title="Send Friend request"
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleSendFriendRequest(otherUser);
                    }}
                  >
                    <IonIcon icon={addOutline} slot="icon-only"></IonIcon>
                  </IonButton>
                );

                // mobile screen
                if (!isTouch) {
                  return (
                    <IonItem
                      key={otherUser.id}
                      button={true}
                      onClick={() => goToProfile(otherUser.id)}
                    >
                      {label}
                      {friendActionButton}
                    </IonItem>
                  );
                }

                return (
                  <IonItemSliding key={otherUser.id}>
                    <IonItem
                      key={otherUser.id}
                      button={true}
                      onClick={() => goToProfile(otherUser.id)}
                    >
                      {label}
                      {friendActionButton}
                    </IonItem>
                    <IonItemOptions side="end">
                      {friendStatus === 'PENDING' ? (
                        <IonItemOption color="medium" onClick={(event) => {
                            event.stopPropagation();
                            setFriendToRemove(otherUser);
                          }}>
                          <IonIcon slot="icon-only" icon={timeOutline}></IonIcon>
                        </IonItemOption>
                      ) : (
                        <IonItemOption
                          color="primary"
                          disabled={isSendingFriendRequest}
                          onClick={() => void handleSendFriendRequest(otherUser)}
                        >
                          <IonIcon slot="icon-only" icon={addOutline}></IonIcon>
                        </IonItemOption>
                      )}
                    </IonItemOptions>
                  </IonItemSliding>
                );
              })}
            </IonList>
          )}
        </IonSegmentContent>
      </IonSegmentView>

      <IonModal isOpen={!!friendToRemove} onDidDismiss={() => setFriendToRemove(null)}>
        <IonHeader>
          <IonToolbar>
            <IonTitle>
              {friendToRemoveStatus === 'PENDING' ? 'Cancel friend request' : 'Remove friend'}
            </IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <p>
            {friendToRemoveStatus === 'PENDING'
              ? `Do you want to cancel your friend request to ${friendToRemove?.name ?? friendToRemove?.email ?? 'this user'}?`
              : `Are you sure you want to remove ${friendToRemove?.name ?? friendToRemove?.email ?? 'this user'} from your friends?`}
          </p>
          <div className="button-group">
            <IonButton fill="outline" disabled={isRemovingFriend} onClick={() => setFriendToRemove(null)}>
              Cancel
            </IonButton>
            <IonButton color="danger" disabled={isRemovingFriend} onClick={() => void handleRemoveFriend()}>
              Confirm
            </IonButton>
          </div>
        </IonContent>
      </IonModal>
    </IonCard>
  );
};

export default SearchPanel;
