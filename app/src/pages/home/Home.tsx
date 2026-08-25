import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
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
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonText,
  IonTitle,
  IonToggle,
  IonToolbar,
  useIonToast,
  useIonRouter,
  useIonViewWillEnter,
  IonFabButton,
  IonFab,
} from "@ionic/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import "./Home.css";
import { addOutline, searchOutline } from "ionicons/icons";
import Header from "@components/header/Header";
import SearchPanel from "@components/search-panel/SearchPanel";
import { OwnedRoomResponse, RoomSummary, RoomVotingMode } from "@dto";
import { LocationAutofillInput } from "@components/location-autofill/LocationAutofillInput";
import {
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from "@/shared/utils/event";
import { useAuth } from "@context/AuthContext";
import { useSpotifySession } from "@context/SpotifySessionContext";
import { useHistory, useLocation } from "react-router-dom";
import { createRoom, getOwnedRoom } from "@services/Room.service";
import {
  createPlaylist,
  listPlaylists,
  type Playlist,
} from "@services/Playlist.service";
import { getSpotifyUserDevices } from "@services/Spotify.service";
import { verifySpotifyConnection } from "@services/Oauth.service";
import {
  listFriendships,
  openFriendshipStream,
  type Friendship,
} from "@services/Friendship.service";
import { getErrorMessage } from "@services/apiFetch";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { DESKTOP_MEDIA_QUERY } from "@/shared/breakpoints";

const SPOTIFY_CONNECTION_REQUIRED_MESSAGE =
  "Connect your Spotify account in User Settings before creating or joining your room.";

const ROOM_DEFAULT_DURATION_MS = 4 * 60 * 60 * 1000;

const getDefaultRoomWindow = () => {
  const start = new Date();
  const end = new Date(start.getTime() + ROOM_DEFAULT_DURATION_MS);
  return {
    start: toDatetimeLocalValue(start.toISOString()),
    end: toDatetimeLocalValue(end.toISOString()),
  };
};

const Home: React.FC = () => {
  const router = useIonRouter();
  const history = useHistory();
  const location = useLocation();
  const [presentToast] = useIonToast();
  const { user } = useAuth();
  const userId = user?.id;
  const { spotifySession, disconnectSpotifySession, setAuthError } =
    useSpotifySession();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [ownedRoom, setOwnedRoom] = useState<RoomSummary | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomIsPublic, setNewRoomIsPublic] = useState(true);
  const [newRoomVotingMode, setNewRoomVotingMode] =
    useState<RoomVotingMode>("EVERYONE");
  const [newRoomLocation, setNewRoomLocation] = useState("");
  const [newRoomLat, setNewRoomLat] = useState<number | null>(null);
  const [newRoomLon, setNewRoomLon] = useState<number | null>(null);
  const [newRoomStartDate, setNewRoomStartDate] = useState(
    () => getDefaultRoomWindow().start,
  );
  const [newRoomEndDate, setNewRoomEndDate] = useState(
    () => getDefaultRoomWindow().end,
  );
  const [isLoadingOwnedRoom, setIsLoadingOwnedRoom] = useState(true);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [ownedRoomError, setOwnedRoomError] = useState("");
  const [createRoomError, setCreateRoomError] = useState("");
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(true);
  const [playlistsError, setPlaylistsError] = useState("");
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [isLoadingFriendships, setIsLoadingFriendships] = useState(true);
  const [friendshipsError, setFriendshipsError] = useState("");
  const [isCreatePlaylistModalOpen, setIsCreatePlaylistModalOpen] =
    useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [newPlaylistIsPublic, setNewPlaylistIsPublic] = useState(true);
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [createPlaylistError, setCreatePlaylistError] = useState("");
  // const [removingFriendId, setRemovingFriendId] = useState<string | null>(null);

  const myPlaylists = useMemo(
    () =>
      playlists.filter(
        (playlist) =>
          playlist.ownerId === userId ||
          playlist.members.some((member) => member.userId === userId),
      ),
    [playlists, userId],
  );

  const acceptedFriends = useMemo(
    () =>
      friendships
        .filter((friendship) => friendship.status === "ACCEPTED")
        .map((friendship) =>
          friendship.requesterId === userId
            ? friendship.addressee
            : friendship.requester,
        ),
    [friendships, userId],
  );

  const goToRoom = (roomId: number) => {
    (document.activeElement as HTMLElement | null)?.blur();
    router.push(`/room/${roomId}`, "forward");
  };

  const goToPlaylist = (playlistId: number) => {
    (document.activeElement as HTMLElement | null)?.blur();
    router.push(`/playlist/${playlistId}`, "forward");
  };

  const openSpotifyConnectionModal = () => {
    const searchParams = new URLSearchParams(location.search);
    searchParams.set("modal", "user-settings");

    history.replace({
      pathname: location.pathname,
      search: `?${searchParams.toString()}`,
      hash: location.hash,
    });
  };

  const presentSpotifyConnectionRequiredToast = () => {
    presentToast({
      message: SPOTIFY_CONNECTION_REQUIRED_MESSAGE,
      duration: 2400,
      color: "warning",
      position: "bottom",
    });
  };

  const presentNoSpotifyDeviceToast = () => {
    presentToast({
      message: "You need to open a spotify player in order to create a room",
      duration: 2400,
      color: "warning",
      position: "bottom",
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
      setIsLoadingOwnedRoom(false);
      return;
    }

    const fetchOwnedRoom = async () => {
      setIsLoadingOwnedRoom(true);
      setOwnedRoomError("");

      try {
        const room: OwnedRoomResponse = await getOwnedRoom();
        if (!room.roomId || !room.name) {
          setOwnedRoom(null);
          return;
        }

        setOwnedRoom({
          id: room.roomId,
          name: room.name,
        });
      } catch (error) {
        console.error(error);
        setOwnedRoom(null);
        setOwnedRoomError("Unable to load your room right now.");
      } finally {
        setIsLoadingOwnedRoom(false);
      }
    };

    void fetchOwnedRoom();
  }, [userId]);

  useEffect(() => {
    if (!userId || !spotifySession) {
      return;
    }

    let cancelled = false;

    const reverifySpotifyConnection = async () => {
      try {
        const connected = await verifySpotifyConnection();
        if (!cancelled && !connected) {
          disconnectSpotifySession();
          setAuthError(
            "Your Spotify session is no longer valid. Please reconnect.",
          );
        }
      } catch (error) {
        console.error(error);
      }
    };

    void reverifySpotifyConnection();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const fetchPlaylists = useCallback(async () => {
    if (!userId) {
      setPlaylists([]);
      setIsLoadingPlaylists(false);
      return;
    }

    setIsLoadingPlaylists(true);
    setPlaylistsError("");

    try {
      const { playlists: fetchedPlaylists } = await listPlaylists();
      setPlaylists(fetchedPlaylists);
    } catch (error) {
      console.error(error);
      setPlaylists([]);
      setPlaylistsError("Unable to load playlists right now.");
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

  const fetchFriendships = useCallback(async () => {
    if (!userId) {
      setFriendships([]);
      setIsLoadingFriendships(false);
      return;
    }

    setIsLoadingFriendships(true);
    setFriendshipsError("");

    try {
      const { friendships: fetchedFriendships } = await listFriendships();
      setFriendships(fetchedFriendships);
    } catch (error) {
      console.error(error);
      setFriendships([]);
      setFriendshipsError("Unable to load friends right now.");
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
        const index = current.findIndex(
          (friendship) => friendship.id === event.friendship.id,
        );

        if (event.type === "removed") {
          return index === -1
            ? current
            : current.filter(
                (friendship) => friendship.id !== event.friendship.id,
              );
        }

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

  const goToProfile = (profileUserId: string) => {
    (document.activeElement as HTMLElement | null)?.blur();
    router.push(`/profile/${profileUserId}`, "forward");
  };

  const handleCreatePlaylist = async () => {
    const trimmedName = newPlaylistName.trim();

    if (!trimmedName) {
      setCreatePlaylistError("Please enter a playlist name.");
      return;
    }

    setIsCreatingPlaylist(true);
    setCreatePlaylistError("");

    try {
      const playlist = await createPlaylist(trimmedName, newPlaylistIsPublic);
      setPlaylists((current) => [playlist, ...current]);
      setNewPlaylistName("");
      setNewPlaylistIsPublic(true);
      setIsCreatePlaylistModalOpen(false);
      goToPlaylist(playlist.id);
    } catch (error) {
      setCreatePlaylistError(
        getErrorMessage(error, "Unable to create the playlist right now."),
      );
    } finally {
      setIsCreatingPlaylist(false);
    }
  };

  const handleMyRoomCardClick = async () => {
    if (!canUseOwnRoomActions()) {
      return;
    }

    if (ownedRoom) {
      goToRoom(ownedRoom.id);
      return;
    }

    if (userId) {
      try {
        const { devices } = await getSpotifyUserDevices();
        if (!devices || devices.length === 0) {
          presentNoSpotifyDeviceToast();
          return;
        }
      } catch (e) {
        console.error(e);
      }
    }

    const defaultWindow = getDefaultRoomWindow();
    setNewRoomStartDate(defaultWindow.start);
    setNewRoomEndDate(defaultWindow.end);
    setCreateRoomError("");
    setIsCreateModalOpen(true);
  };

  const handleCreateRoom = async () => {
    if (!userId) {
      setCreateRoomError("You need to be logged in to create a room.");
      return;
    }

    if (!spotifySession) {
      setCreateRoomError(
        "Connect your Spotify account before creating a room.",
      );
      presentSpotifyConnectionRequiredToast();
      setIsCreateModalOpen(false);
      openSpotifyConnectionModal();
      return;
    }

    const trimmedName = newRoomName.trim();

    if (!trimmedName) {
      setCreateRoomError("Please enter a room name.");
      return;
    }

    setIsCreatingRoom(true);
    setCreateRoomError("");

    try {
      const { devices } = await getSpotifyUserDevices();
      if (!devices || devices.length === 0) {
        presentNoSpotifyDeviceToast();
        setCreateRoomError(
          "You need to open a spotify player in order to create a room",
        );
        setIsCreateModalOpen(false);
        return;
      }

      const room: RoomSummary = await createRoom({
        name: trimmedName,
        isPublic: newRoomIsPublic,
        votingMode: newRoomVotingMode,
        eventLocation: newRoomLocation || null,
        eventLatitude: newRoomLat,
        eventLongitude: newRoomLon,
        eventStartDate: fromDatetimeLocalValue(newRoomStartDate),
        eventEndDate: fromDatetimeLocalValue(newRoomEndDate),
        spotifySession,
      });

      setOwnedRoom(room);
      setNewRoomName("");
      setNewRoomIsPublic(true);
      setNewRoomVotingMode("EVERYONE");
      setNewRoomLocation("");
      setNewRoomLat(null);
      setNewRoomLon(null);
      const defaultWindow = getDefaultRoomWindow();
      setNewRoomStartDate(defaultWindow.start);
      setNewRoomEndDate(defaultWindow.end);
      setIsCreateModalOpen(false);
      goToRoom(room.id);
    } catch (error) {
      console.error(error);
      const message =
        error instanceof Error
          ? error.message
          : "Unable to create the room right now.";
      if (
        message.includes("open a spotify player") ||
        message.includes("NO_CONNECTED_DEVICE") ||
        message.includes("device")
      ) {
        presentNoSpotifyDeviceToast();
        setIsCreateModalOpen(false);
      }
      setCreateRoomError(message);
    } finally {
      setIsCreatingRoom(false);
    }
  };

  const goToSearch = () => {
    (document.activeElement as HTMLElement | null)?.blur();
    router.push("/search", "forward");
  };

  return (
    <IonPage>
      <Header
        headerMessage={user && user.name ? `Hello ${user.name}` : undefined}
      />
      <IonContent fullscreen className="ion-padding">
        {!isDesktop && (
          <IonFab slot="fixed" vertical="top" horizontal="end">
            <IonFabButton size="small" onClick={goToSearch} title="Search">
              <IonIcon icon={searchOutline} />
            </IonFabButton>
          </IonFab>
        )}
        <div className="home-container">
          <div className="top-home-container">
            <IonCard>
              <IonCardHeader>
                <IonCardTitle>My Room</IonCardTitle>
              </IonCardHeader>
              <IonCardContent>
                {isLoadingOwnedRoom && "Checking your room configuration..."}
                {!!ownedRoomError && (
                  <IonText color="danger">
                    <p className="home-message">{ownedRoomError}</p>
                  </IonText>
                )}
                {!isLoadingOwnedRoom && !ownedRoomError && (
                  <div className="room-card-shell">
                    <div
                      role="button"
                      tabIndex={0}
                      className="room-card-action"
                      onClick={handleMyRoomCardClick}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          handleMyRoomCardClick();
                        }
                      }}
                    >
                      <div className="room-card-action-copy">
                        <span className="room-card-action-title">
                          {ownedRoom ? ownedRoom.name : "Create a room"}
                        </span>
                        <span className="room-card-action-subtitle">
                          {ownedRoom
                            ? "Jump into your shared queue."
                            : "No room configured, click to create one."}
                        </span>
                      </div>
                      <div className="room-card-action-cta">
                        {spotifySession ? (
                          <span className="room-status-inline">
                            <span className="room-status-led" />
                            <span>Online</span>
                          </span>
                        ) : (
                          <IonIcon
                            icon={addOutline}
                            className="room-card-action-icon"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </IonCardContent>
            </IonCard>
          </div>
          <div className="bottom-home-container">
            <div className="left-home-container">
              <IonCard className="stretch-card">
                <IonCardHeader>
                  <IonCardTitle>
                    <div className="playlist-card-header">Your Friends</div>
                  </IonCardTitle>
                </IonCardHeader>
                <IonCardContent>
                  {isLoadingFriendships && (
                    <p className="home-message">Loading your friends...</p>
                  )}
                  {!isLoadingFriendships && !!friendshipsError && (
                    <IonText color="danger">
                      <p className="home-message">{friendshipsError}</p>
                    </IonText>
                  )}
                  {!isLoadingFriendships &&
                    !friendshipsError &&
                    acceptedFriends.length === 0 && (
                      <p className="home-message">
                        No friends yet, add some from the Users tab.
                      </p>
                    )}
                  {!isLoadingFriendships &&
                    !friendshipsError &&
                    acceptedFriends.length > 0 && (
                      <IonList>
                        {acceptedFriends.map((friend) => (
                          <IonItem
                            key={friend.id}
                            button={true}
                            onClick={() => goToProfile(friend.id)}
                          >
                            <IonLabel>{friend.name || friend.email}</IonLabel>
                            {/* <IonButton
                              slot="end"
                              fill="clear"
                              color="danger"
                              disabled={removingFriendId === friend.id}
                              onClick={(event) => {
                                event.stopPropagation();
                                void handleRemoveFriend(friend.id);
                              }}
                            >
                              <IonIcon icon={trashOutline} />
                            </IonButton> */}
                          </IonItem>
                        ))}
                      </IonList>
                    )}
                </IonCardContent>
              </IonCard>

              <IonCard className="stretch-card">
                <IonCardHeader>
                  <IonCardTitle>
                    <div className="playlist-card-header">
                      Your collaborative Playlists
                      <IonButton
                        color="dark"
                        onClick={() => {
                          setCreatePlaylistError("");
                          setIsCreatePlaylistModalOpen(true);
                        }}
                      >
                        <IonIcon icon={addOutline} />
                      </IonButton>
                    </div>
                  </IonCardTitle>
                </IonCardHeader>
                <IonCardContent>
                  {isLoadingPlaylists && (
                    <p className="home-message">Loading your playlists...</p>
                  )}
                  {!isLoadingPlaylists && !!playlistsError && (
                    <IonText color="danger">
                      <p className="home-message">{playlistsError}</p>
                    </IonText>
                  )}
                  {!isLoadingPlaylists &&
                    !playlistsError &&
                    myPlaylists.length === 0 && (
                      <p className="home-message">
                        No playlists yet, create one with the + button.
                      </p>
                    )}
                  {!isLoadingPlaylists &&
                    !playlistsError &&
                    myPlaylists.length > 0 && (
                      <IonList>
                        {myPlaylists.map((playlist) => (
                          <IonItem
                            key={playlist.id}
                            button={true}
                            onClick={() => goToPlaylist(playlist.id)}
                          >
                            <IonLabel>{playlist.name}</IonLabel>
                          </IonItem>
                        ))}
                      </IonList>
                    )}
                </IonCardContent>
              </IonCard>
            </div>
            {isDesktop && (
              <div className="right-home-container">
                <SearchPanel fillHeight />
              </div>
            )}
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
                <IonButton onClick={() => setIsCreateModalOpen(false)}>
                  Close
                </IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <IonCard className="ion-margin">
              <IonCardContent>
                <IonInput
                  label="Room name"
                  labelPlacement="stacked"
                  placeholder="Enter a room name"
                  value={newRoomName}
                  onIonInput={(event) =>
                    setNewRoomName(event.detail.value ?? "")
                  }
                />
                <IonItem lines="none" className="ion-no-padding">
                  <IonLabel>Room visibility</IonLabel>
                </IonItem>
                <IonSegment
                  value={newRoomIsPublic ? "public" : "private"}
                  onIonChange={(event) =>
                    setNewRoomIsPublic(event.detail.value === "public")
                  }
                >
                  <IonSegmentButton value="public">
                    <IonLabel>Public</IonLabel>
                  </IonSegmentButton>
                  <IonSegmentButton value="private">
                    <IonLabel>Private</IonLabel>
                  </IonSegmentButton>
                </IonSegment>

                <IonItem lines="none" className="ion-no-padding">
                  <IonSelect
                    label="Who can vote"
                    labelPlacement="stacked"
                    value={newRoomVotingMode}
                    onIonChange={(event) =>
                      setNewRoomVotingMode(event.detail.value as RoomVotingMode)
                    }
                  >
                    <IonSelectOption value="EVERYONE">Everyone</IonSelectOption>
                    <IonSelectOption value="INVITED">Invited</IonSelectOption>
                    <IonSelectOption value="PRESENT">
                      Present at event
                    </IonSelectOption>
                  </IonSelect>
                </IonItem>
                {newRoomVotingMode === "INVITED" && !newRoomIsPublic && (
                  <IonText color="medium">
                    <p className="home-message">
                      "Invited" has no effect on private rooms: every member is
                      already invited.
                    </p>
                  </IonText>
                )}

                <LocationAutofillInput
                  value={newRoomLocation}
                  label="Event location"
                  onSelectLocation={(location, latitude, longitude) => {
                    setNewRoomLocation(location);
                    setNewRoomLat(latitude);
                    setNewRoomLon(longitude);
                  }}
                  onClearLocation={() => {
                    setNewRoomLocation("");
                    setNewRoomLat(null);
                    setNewRoomLon(null);
                  }}
                />

                <IonInput
                  label="Event start"
                  labelPlacement="stacked"
                  type="datetime-local"
                  value={newRoomStartDate}
                  onIonInput={(event) =>
                    setNewRoomStartDate(event.detail.value ?? "")
                  }
                />
                <IonInput
                  label="Event end"
                  labelPlacement="stacked"
                  type="datetime-local"
                  value={newRoomEndDate}
                  onIonInput={(event) =>
                    setNewRoomEndDate(event.detail.value ?? "")
                  }
                />

                {!!createRoomError && (
                  <IonText color="danger">
                    <p className="home-message">{createRoomError}</p>
                  </IonText>
                )}
                <div className="create-room-button">
                  <IonButton
                    onClick={handleCreateRoom}
                    disabled={isCreatingRoom}
                  >
                    {isCreatingRoom ? "Creating..." : "Create"}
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
                <IonButton onClick={() => setIsCreatePlaylistModalOpen(false)}>
                  Close
                </IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <IonCard className="ion-margin">
              <IonCardContent>
                <IonInput
                  label="Playlist name"
                  labelPlacement="stacked"
                  placeholder="Enter a playlist name"
                  value={newPlaylistName}
                  onIonInput={(event) =>
                    setNewPlaylistName(event.detail.value ?? "")
                  }
                />
                <IonItem lines="none" className="ion-no-padding">
                  <IonToggle
                    checked={newPlaylistIsPublic}
                    onIonChange={(event) =>
                      setNewPlaylistIsPublic(event.detail.checked)
                    }
                  >
                    Public playlist
                  </IonToggle>
                </IonItem>
                {!!createPlaylistError && (
                  <IonText color="danger">
                    <p className="home-message">{createPlaylistError}</p>
                  </IonText>
                )}
                <div className="playlist-modal-submit-button">
                  <IonButton
                    onClick={() => void handleCreatePlaylist()}
                    disabled={isCreatingPlaylist}
                  >
                    {isCreatingPlaylist ? "Creating..." : "Create"}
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
