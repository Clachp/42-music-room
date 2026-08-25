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
  IonText,
  IonToast,
} from "@ionic/react";
import {
  arrowDownOutline,
  arrowUpOutline,
  addOutline,
  settingsOutline,
} from "ionicons/icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import "./Room.css";
import Header from "@components/header/Header";
import {
  QueueVoteRequest,
  QueueVoteStatus,
  RoomLiveState,
  RoomPlaybackResponse,
  RoomQueueItem,
  SpotifyTrackSummary,
  UpdateRoomSettingsRequest,
} from "@dto";
import PlayerController from "@components/player-controller/PlayerController";
import SongSearch from "@components/song-search/SongSearch";
import RoomMembersModal from "@components/room-members/RoomMembersModal";
import { useAuth } from "@context/AuthContext";
import {
  fetchRoomLiveState,
  joinRoom,
  playNextRoomTrack,
  playRoomPlayback,
  subscribeToRoomLiveState,
  updateLiveLocation,
  updateRoomSettings,
  voteOnQueueItem as voteOnQueueItemRequest,
} from "@services/Room.service";
import { watchCurrentCoordinates } from "@services/geolocation";
import {
  pauseSpotify,
  playSpotify,
  setSpotifyVolume,
} from "@services/Spotify.service";
import {
  listDelegations,
  sendPlayerAction,
} from "@services/Delegation.service";
import { API_BASE_URL } from "@services/types";
import { apiFetch } from "@services/apiFetch";

const getVoteButtonColor = (
  userVote: QueueVoteStatus | null,
  voteStatus: QueueVoteStatus,
) => {
  if (userVote !== voteStatus) {
    return "medium";
  }

  return voteStatus === "upvote" ? "success" : "danger";
};

const spotifyTrackPathToUri = (path: string) => {
  if (path.startsWith("spotify:track:")) {
    return path;
  }

  try {
    const url = new URL(path);
    const trackMatch = url.pathname.match(/^\/track\/([A-Za-z0-9]+)$/);

    return trackMatch ? `spotify:track:${trackMatch[1]}` : null;
  } catch {
    return null;
  }
};

const Room: React.FC = () => {
  const { user } = useAuth();
  const userId = user?.id;
  const { roomId: roomIdParam } = useParams<{ roomId?: string }>();
  const roomId = Number(roomIdParam);

  const [liveState, setLiveState] = useState<RoomLiveState | null>(null);
  const [isRoomLoading, setIsRoomLoading] = useState(true);
  const [roomError, setRoomError] = useState("");
  const [isSongSearchOpen, setIsSongSearchOpen] = useState(false);
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const closeSongSearch = useCallback(() => setIsSongSearchOpen(false), []);
  const closeMembersModal = useCallback(() => setIsMembersOpen(false), []);
  const [isVotingQueueItemId, setIsVotingQueueItemId] = useState<number | null>(
    null,
  );
  const [activePlayerAction, setActivePlayerAction] = useState<
    "next" | "pause" | "play" | null
  >(null);
  const [myDelegationId, setMyDelegationId] = useState<number | null>(null);
  const [hasDelegation, setHasDelegation] = useState<boolean | null>(null);
  const hasAttemptedJoinRef = useRef(false);
  const [permissionToastMessage, setPermissionToastMessage] = useState("");
  const [voteErrorMessage, setVoteErrorMessage] = useState("");
  const [progressMs, setProgressMs] = useState(0);
  const [volumePercent, setVolumePercent] = useState<number | undefined>(
    undefined,
  );
  const hasReceivedLiveState = useRef(false);

  useEffect(() => {
    if (!userId) {
      setLiveState(null);
      setRoomError("You need to be logged in to load this room.");
      setIsRoomLoading(false);
      return;
    }

    if (!roomId) {
      setLiveState(null);
      setRoomError("Open a room from the room list to load its details.");
      setIsRoomLoading(false);
      return;
    }

    setIsRoomLoading(true);
    setRoomError("");
    hasReceivedLiveState.current = false;

    return subscribeToRoomLiveState(roomId, {
      onError: () => {
        if (hasReceivedLiveState.current) {
          return;
        }

        setIsRoomLoading(false);
        setRoomError("Unable to keep the room in sync.");
      },
      onState: (nextState) => {
        hasReceivedLiveState.current = true;
        setLiveState(nextState);
        setIsRoomLoading(false);
        setRoomError("");
      },
    });
  }, [roomId, userId]);

  const refreshState = useCallback(() => {
    if (!roomId || !userId) return;
    void fetchRoomLiveState(roomId, userId).then((nextState) => {
      if (nextState) {
        setLiveState(nextState);
      }
    });
  }, [roomId, userId]);

  const scheduleRefreshState = useCallback(() => {
    refreshState();
    setTimeout(() => {
      refreshState();
    }, 1000);
  }, [refreshState]);

  useEffect(() => {
    if (!roomId || !userId) return;
    const interval = setInterval(() => {
      refreshState();
    }, 4000);
    return () => clearInterval(interval);
  }, [roomId, userId, refreshState]);

  const isRoomOwner = liveState?.ownerId === userId;

  const voteEligibility = useMemo(() => {
    if (!liveState || isRoomOwner) {
      return { eligible: true, reason: "" };
    }

    if (!liveState.canVoteBase) {
      return {
        eligible: false,
        reason:
          liveState.voteIneligibleReason ||
          "You are not allowed to vote in this room.",
      };
    }

    return { eligible: true, reason: "" };
  }, [liveState, isRoomOwner]);

  const votingMode = liveState?.votingMode;
  const hasWarnedAboutLocationRef = useRef(false);

  // In PRESENT-mode rooms, non-owners must be near the event to vote. Stream
  // the device's live position to the server (instead of relying on a
  // possibly-stale profile location) so that check reflects where the user
  // actually is right now.
  useEffect(() => {
    hasWarnedAboutLocationRef.current = false;

    if (!userId || !roomId || isRoomOwner || votingMode !== "PRESENT") {
      return;
    }

    let lastSentAt = 0;
    const minIntervalMs = 20_000;

    const stopWatching = watchCurrentCoordinates(
      ({ latitude, longitude }) => {
        const now = Date.now();
        if (now - lastSentAt < minIntervalMs) {
          return;
        }
        lastSentAt = now;
        void updateLiveLocation(latitude, longitude).catch(() => {
          // Best-effort: the periodic room refresh will retry on the next fix.
        });
      },
      () => {
        if (!hasWarnedAboutLocationRef.current) {
          hasWarnedAboutLocationRef.current = true;
          setVoteErrorMessage(
            "Enable location access so we can confirm you're at the event to vote.",
          );
        }
      },
    );

    return stopWatching;
  }, [userId, roomId, isRoomOwner, votingMode]);

  useEffect(() => {
    if (!userId || !roomId || isRoomOwner) {
      setMyDelegationId(null);
      setHasDelegation(null);
      return;
    }
    listDelegations("delegate", "ACCEPTED", roomId)
      .then(({ delegations }) => {
        const cohost = delegations.find((d) => d.role === "COHOST");
        setMyDelegationId(cohost?.id ?? null);
        setHasDelegation(delegations.length > 0);
      })
      .catch(() => {
        setMyDelegationId(null);
        setHasDelegation(null);
      });
  }, [userId, roomId, isRoomOwner]);

  useEffect(() => {
    hasAttemptedJoinRef.current = false;
  }, [roomId]);

  // Auto-join a public room as GUEST the first time a non-member opens it.
  useEffect(() => {
    if (
      hasAttemptedJoinRef.current ||
      !userId ||
      !roomId ||
      isRoomOwner ||
      !liveState?.isPublic ||
      hasDelegation !== false
    ) {
      return;
    }

    hasAttemptedJoinRef.current = true;

    void joinRoom(roomId)
      .then((delegation) => {
        setHasDelegation(true);
        if (delegation?.role === "COHOST") {
          setMyDelegationId(delegation.id);
        }
      })
      .catch((error) => {
        console.error(error);
        hasAttemptedJoinRef.current = false;
      });
  }, [userId, roomId, isRoomOwner, liveState?.isPublic, hasDelegation]);

  const queueTracks = liveState?.queue ?? [];
  const roomPlayback = liveState?.roomPlayback ?? null;
  const currentlyPlaying = liveState?.spotifyPlayback?.item ?? null;
  const isCurrentTrackPlaying = Boolean(liveState?.spotifyPlayback?.is_playing);

  // Sync progress from SSE then tick locally
  useEffect(() => {
    const serverProgress = liveState?.spotifyPlayback?.progress_ms ?? 0;
    setProgressMs(serverProgress);
  }, [
    liveState?.spotifyPlayback?.progress_ms,
    liveState?.spotifyPlayback?.item?.uri,
  ]);

  useEffect(() => {
    if (!isCurrentTrackPlaying) return;
    const id = setInterval(() => setProgressMs((p) => p + 1000), 1000);
    return () => clearInterval(id);
  }, [isCurrentTrackPlaying, liveState?.spotifyPlayback?.item?.uri]);

  // Fetch volume once when room loads
  useEffect(() => {
    if (!userId || !roomId) return;
    apiFetch(`${API_BASE_URL}/spotify/playback/volume?roomId=${roomId}`)
      .then((r) => r.json())
      .then((data: { volume_percent: number | null }) => {
        if (typeof data.volume_percent === "number")
          setVolumePercent(data.volume_percent);
      })
      .catch(() => {});
  }, [roomId, userId]);

  // Only the current track is ever handed to Spotify: the backend watches for
  // it to end and explicitly plays the next custom-queue track itself, so votes
  // cast after playback starts are honored instead of Spotify auto-advancing
  // through a stale, pre-loaded list.
  const buildRoomPlaybackUris = (playback: RoomPlaybackResponse | null) => {
    if (!playback?.currentTrack) {
      return [];
    }

    const uri = spotifyTrackPathToUri(playback.currentTrack.path);
    return uri ? [uri] : [];
  };

  const buildDirectPlaybackUris = (track: SpotifyTrackSummary) => [track.uri];

  const updateQueue = (queue: RoomQueueItem[]) => {
    setLiveState((currentState) =>
      currentState
        ? {
            ...currentState,
            queue,
          }
        : currentState,
    );
  };

  const voteOnQueueItem = async (
    queueItemId: number,
    voteStatus: QueueVoteRequest["voteStatus"],
  ) => {
    if (!userId) {
      setVoteErrorMessage("You need to be logged in to vote.");
      return;
    }

    setIsVotingQueueItemId(queueItemId);

    try {
      const payload: QueueVoteRequest = { queueItemId, voteStatus };
      updateQueue(await voteOnQueueItemRequest(payload));
    } catch (error) {
      console.error(error);
      setVoteErrorMessage(
        error instanceof Error ? error.message : "Unable to update the vote.",
      );
      refreshState();
    } finally {
      setIsVotingQueueItemId(null);
    }
  };

  const formatRoomPlaybackError = (error: unknown): string => {
    if (!error) return "Unable to update Spotify playback.";
    const message = error instanceof Error ? error.message : String(error);
    const lower = message.toLowerCase();

    if (
      lower.includes("no connected spotify device") ||
      lower.includes("no active device") ||
      lower.includes("no_active_device") ||
      lower.includes("device not found") ||
      lower.includes("no device") ||
      lower.includes("open a spotify player")
    ) {
      return "No connected Spotify device found. Please open a Spotify player.";
    }

    if (
      lower.includes("cannot connect") ||
      lower.includes("not connected") ||
      lower.includes("session for this user has expired") ||
      lower.includes("expired") ||
      lower.includes("unauthorized") ||
      lower.includes("reconnect")
    ) {
      return "Cannot connect to Spotify API. Please check your Spotify account connection in settings.";
    }

    if (message && message !== "Unable to update Spotify playback.") {
      return message;
    }

    return "Unable to update Spotify playback due to an unexpected issue.";
  };

  const callRoomPlaybackEndpoint = async (
    action: "next" | "play",
    endpoint: "next" | "play",
  ) => {
    if (!userId || !roomId) {
      setRoomError("Open a room while logged in to control room playback.");
      return;
    }

    setActivePlayerAction(action);
    setRoomError("");

    try {
      const playback = await (endpoint === "next"
        ? playNextRoomTrack(roomId)
        : playRoomPlayback(roomId));
      const uris = buildRoomPlaybackUris(playback);

      if (uris.length > 0) {
        await playSpotify({
          roomId,
          positionMs: 0,
          uris,
        });
      }
    } catch (error) {
      console.error(error);
      setRoomError(formatRoomPlaybackError(error));
    } finally {
      setActivePlayerAction(null);
      scheduleRefreshState();
    }
  };

  const callSpotifyPlayerEndpoint = async (
    action: "pause" | "play",
    endpoint: "pause" | "play",
  ) => {
    if (!userId || !roomId) {
      const message =
        "Open a room while logged in to control Spotify playback.";
      setRoomError(message);
      throw new Error(message);
    }

    setActivePlayerAction(action);
    setRoomError("");

    try {
      await (endpoint === "pause"
        ? pauseSpotify({ roomId })
        : playSpotify({ roomId }));
    } catch (error) {
      console.error(error);
      const formatted = formatRoomPlaybackError(error);
      setRoomError(formatted);
      throw new Error(formatted);
    } finally {
      setActivePlayerAction(null);
      scheduleRefreshState();
    }
  };

  const callDelegatePlayerAction = async (
    action: "play" | "pause" | "next",
  ) => {
    if (!myDelegationId) return;
    setActivePlayerAction(action);
    setRoomError("");
    try {
      await sendPlayerAction(myDelegationId, action);
    } catch (error) {
      setRoomError(formatRoomPlaybackError(error));
    } finally {
      setActivePlayerAction(null);
      scheduleRefreshState();
    }
  };

  const isCohostDelegate = myDelegationId !== null;
  const canControlPlayer = isRoomOwner || isCohostDelegate;

  const handleSettingsChange = useCallback(
    (settings: Partial<Omit<UpdateRoomSettingsRequest, "roomId">>) => {
      if (!roomId) return;
      void updateRoomSettings({ roomId, ...settings }).catch((error) => {
        console.error(error);
      });
    },
    [roomId],
  );

  const showPlayerPermissionToast = () => {
    setPermissionToastMessage(
      "Only the room owner or a Co-host can control playback.",
    );
  };

  const handleSearchTrackPlay = async (track: SpotifyTrackSummary) => {
    if (!canControlPlayer) {
      showPlayerPermissionToast();
      return;
    }

    if (!userId || !roomId) {
      setRoomError("Open a room while logged in to control Spotify playback.");
      return;
    }

    const uris = buildDirectPlaybackUris(track);

    if (uris.length === 0) {
      const message = "Unable to play this track.";
      setRoomError(message);
      throw new Error(message);
    }

    setActivePlayerAction("play");
    setRoomError("");

    try {
      if (isRoomOwner) {
        await playSpotify({
          roomId,
          positionMs: 0,
          uris,
        });
      } else if (myDelegationId) {
        await sendPlayerAction(myDelegationId, "play", {
          positionMs: 0,
          uris,
        });
      }
    } catch (error) {
      console.error(error);
      const formatted = formatRoomPlaybackError(error);
      setRoomError(formatted);
      throw new Error(formatted);
    } finally {
      setActivePlayerAction(null);
      scheduleRefreshState();
    }
  };

  const handleVolumeChange = async (vol: number) => {
    if (!userId || !roomId) return;
    const prev = volumePercent;
    setVolumePercent(vol);
    try {
      await setSpotifyVolume({ roomId, volumePercent: vol });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("VOLUME_CONTROL_DISALLOW")) {
        setVolumePercent(undefined);
      } else {
        setVolumePercent(prev);
      }
    }
  };
  const artistNames = currentlyPlaying?.artists
    .map((artist) => artist.name)
    .join(", ");
  const coverArtUrl = currentlyPlaying?.album.images[0]?.url;
  const trackUrl = currentlyPlaying?.external_urls?.spotify;
  const hasQueuedTracks = queueTracks.length > 0;
  const nextTrackLabel = queueTracks[0]
    ? `${queueTracks[0].track.name} - ${queueTracks[0].track.artist}`
    : "";
  const eventWindowLabel = [liveState?.eventStartDate, liveState?.eventEndDate]
    .filter((date): date is string => Boolean(date))
    .map((date) => new Date(date).toLocaleString())
    .join(" - ");

  return (
    <IonPage>
      <Header backHref="/home" showBackButton={true} />
      <IonContent fullscreen className="ion-padding">
        <div
          className={`room-page-content ${!isRoomLoading ? "room-page-content-with-player" : ""}`}
        >
          {liveState?.name && (
            <h1 className="room-title ion-text-center">{liveState.name}</h1>
          )}
          {(liveState?.eventLocation || eventWindowLabel) && (
            <div className="room-event-subtitle ion-text-center">
              {liveState?.eventLocation && <div>{liveState.eventLocation}</div>}
              {eventWindowLabel && <div>{eventWindowLabel}</div>}
            </div>
          )}
          <div
            className="ion-display-flex ion-justify-content-center"
            style={{ gap: 8 }}
          >
            {voteEligibility.eligible && (
              <IonButton
                className="ion-padding"
                color="warning"
                onClick={() => setIsSongSearchOpen(true)}
                disabled={!roomId}
              >
                <IonIcon icon={addOutline} className="ion-padding-end" />
                Propose a song
              </IonButton>
            )}
            <IonButton
              className="ion-padding"
              color="medium"
              onClick={() => setIsMembersOpen(true)}
              disabled={!roomId}
            >
              <IonIcon icon={settingsOutline} className="ion-padding-end" />
              Room Settings
            </IonButton>
          </div>
          {!roomId && (
            <IonText color="warning">
              <p className="room-banner-message">
                Open a room from the room list to propose songs.
              </p>
            </IonText>
          )}
          {(isRoomLoading || !!roomError || currentlyPlaying) && (
            <IonCard>
              <IonCardSubtitle className="ion-padding-top ion-padding-start">
                Currently playing :
              </IonCardSubtitle>
              <IonCardContent>
                {isRoomLoading && (
                  <div className="currently-playing-state">
                    <IonSpinner name="crescent" />
                  </div>
                )}
                {!isRoomLoading && !!roomError && (
                  <IonText color="danger">
                    <p className="currently-playing-state">{roomError}</p>
                  </IonText>
                )}
                {!isRoomLoading && !roomError && currentlyPlaying && (
                  <div>
                    <div className="currently-playing-card">
                      {coverArtUrl && (
                        <img
                          src={coverArtUrl}
                          alt={`Cover art for ${currentlyPlaying.name}`}
                          className="currently-playing-artwork"
                        />
                      )}
                      <div className="currently-playing-copy">
                        <div className="currently-playing-title">
                          {currentlyPlaying.name}
                        </div>
                        <div className="currently-playing-meta">
                          {artistNames}
                        </div>
                        <div className="currently-playing-meta">
                          {currentlyPlaying.album.name}
                        </div>
                      </div>
                      {trackUrl && (
                        <a
                          href={trackUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="currently-playing-link"
                        >
                          Open in Spotify
                        </a>
                      )}
                    </div>
                    {hasQueuedTracks && (
                      <div className="next-track-container">
                        Next track :
                        <div className="next-track-label">{nextTrackLabel}</div>
                      </div>
                    )}
                  </div>
                )}
              </IonCardContent>
            </IonCard>
          )}
          {!isRoomLoading && !roomError && !currentlyPlaying && (
            <IonText color="medium">
              <p className="currently-playing-state room-empty-player-message">
                Select and play a song from the propose a song menu.
              </p>
            </IonText>
          )}
          {!isRoomLoading && !voteEligibility.eligible && (
            <IonText color="warning">
              <p className="room-banner-message">{voteEligibility.reason}</p>
            </IonText>
          )}
          {(isRoomLoading || !!roomError || queueTracks.length > 0) && (
            <IonList>
              {isRoomLoading && (
                <IonItem lines="none">
                  <IonLabel className="queue-state">
                    <IonSpinner name="crescent" />
                  </IonLabel>
                </IonItem>
              )}
              {!isRoomLoading && !!roomError && (
                <IonItem lines="none">
                  <IonLabel className="queue-state ion-text-wrap">
                    <IonText color="danger">{roomError}</IonText>
                  </IonLabel>
                </IonItem>
              )}
              {!isRoomLoading &&
                !roomError &&
                queueTracks.map((queueItem) => {
                  const upvoteColor = getVoteButtonColor(
                    queueItem.userVote,
                    "upvote",
                  );
                  const downvoteColor = getVoteButtonColor(
                    queueItem.userVote,
                    "downvote",
                  );

                  return (
                    <IonItem key={queueItem.id}>
                      <IonLabel>
                        <div className="list-item">
                          <div className="queue-track-copy">
                            <div className="queue-track-title">
                              {queueItem.track.name}
                            </div>
                            <div className="queue-track-artist">
                              {queueItem.track.artist}
                            </div>
                          </div>
                          <div className="queue-track-actions">
                            {voteEligibility.eligible ? (
                              <>
                                <IonButton
                                  color={upvoteColor}
                                  fill="clear"
                                  aria-label={`Vote ${queueItem.track.name} up`}
                                  disabled={
                                    isVotingQueueItemId === queueItem.id
                                  }
                                  onClick={() =>
                                    void voteOnQueueItem(queueItem.id, "upvote")
                                  }
                                >
                                  <IonIcon icon={arrowUpOutline} />
                                  <div className="ion-padding-start">
                                    {queueItem.upvote}
                                  </div>
                                </IonButton>
                                <IonButton
                                  color={downvoteColor}
                                  fill="clear"
                                  aria-label={`Vote ${queueItem.track.name} down`}
                                  disabled={
                                    isVotingQueueItemId === queueItem.id
                                  }
                                  onClick={() =>
                                    void voteOnQueueItem(
                                      queueItem.id,
                                      "downvote",
                                    )
                                  }
                                >
                                  <IonIcon icon={arrowDownOutline} />
                                  <div className="ion-padding-start">
                                    {queueItem.downvote}
                                  </div>
                                </IonButton>
                              </>
                            ) : (
                              <div className="queue-track-vote-counts">
                                <span>{queueItem.upvote} up</span>
                                <span>{queueItem.downvote} down</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </IonLabel>
                    </IonItem>
                  );
                })}
            </IonList>
          )}
        </div>
      </IonContent>
      {!isRoomLoading && (
        <PlayerController
          activeAction={activePlayerAction}
          disabled={false}
          isPlaying={isCurrentTrackPlaying}
          isNextDisabled={!hasQueuedTracks}
          progressMs={progressMs}
          durationMs={currentlyPlaying?.duration_ms}
          volumePercent={volumePercent}
          canControlVolume={canControlPlayer}
          onVolumeChange={(vol) => void handleVolumeChange(vol)}
          onNext={() => {
            if (!canControlPlayer) {
              showPlayerPermissionToast();
              return;
            }
            void callRoomPlaybackEndpoint("next", "next");
          }}
          onTogglePlayback={() => {
            if (!canControlPlayer) {
              showPlayerPermissionToast();
              return;
            }
            void (isCurrentTrackPlaying
              ? isRoomOwner
                ? callSpotifyPlayerEndpoint("pause", "pause")
                : callDelegatePlayerAction("pause")
              : currentlyPlaying
                ? isRoomOwner
                  ? callSpotifyPlayerEndpoint("play", "play")
                  : callDelegatePlayerAction("play")
                : roomPlayback?.hasCustomQueue
                  ? callRoomPlaybackEndpoint("play", "play")
                  : isRoomOwner
                    ? callSpotifyPlayerEndpoint("play", "play")
                    : callDelegatePlayerAction("play"));
          }}
        />
      )}
      <SongSearch
        isOpen={isSongSearchOpen}
        onClose={closeSongSearch}
        roomId={roomId}
        canControlPlayer={canControlPlayer}
        hasCurrentTrack={Boolean(currentlyPlaying)}
        onPlayTrack={handleSearchTrackPlay}
        onPlayerPermissionDenied={showPlayerPermissionToast}
        onTrackQueued={refreshState}
      />
      <RoomMembersModal
        isOpen={isMembersOpen}
        onClose={closeMembersModal}
        roomId={roomId}
        isOwner={isRoomOwner}
        isPublic={liveState?.isPublic ?? false}
        votingMode={liveState?.votingMode ?? "EVERYONE"}
        eventLocation={liveState?.eventLocation ?? null}
        eventLatitude={liveState?.eventLatitude ?? null}
        eventLongitude={liveState?.eventLongitude ?? null}
        eventStartDate={liveState?.eventStartDate ?? null}
        eventEndDate={liveState?.eventEndDate ?? null}
        onSettingsChange={handleSettingsChange}
      />
      <IonToast
        isOpen={Boolean(permissionToastMessage)}
        onDidDismiss={() => setPermissionToastMessage("")}
        message={permissionToastMessage}
        duration={2500}
        position="bottom"
        color="warning"
      />
      <IonToast
        isOpen={Boolean(voteErrorMessage)}
        onDidDismiss={() => setVoteErrorMessage("")}
        message={voteErrorMessage}
        duration={2500}
        position="bottom"
        color="danger"
      />
    </IonPage>
  );
};

export default Room;
