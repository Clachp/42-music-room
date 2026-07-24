import {
  IonBackButton,
  IonBadge,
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
  IonSearchbar,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonText,
  IonTitle,
  IonToggle,
  IonToolbar,
  useIonAlert
} from '@ionic/react';
import { useEffect, useMemo, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { openOutline, trashOutline } from 'ionicons/icons';
import './Playlist.css';
import { useAuth } from '@context/AuthContext';
import {
  addPlaylistMember,
  addTrackToPlaylist,
  deletePlaylist,
  getPlaylist,
  getPlaylistTracks,
  joinPlaylist,
  leavePlaylist,
  openPlaylistStream,
  removePlaylistMember,
  removeTrackFromPlaylist,
  searchPlaylistTracks,
  updatePlaylist,
  updatePlaylistMemberRole,
  type Playlist as PlaylistData,
  type PlaylistRole,
  type PlaylistTrackItem,
  type SpotifyTrackResult
} from '@services/Playlist.service';
import { getUsers, type UserSummary } from '@services/User.service';

const Playlist: React.FC = () => {
  const { user } = useAuth();
  const userId = user?.id;
  const history = useHistory();
  const [presentAlert] = useIonAlert();
  const { id } = useParams<{ id: string }>();
  const playlistId = Number(id);

  const [playlist, setPlaylist] = useState<PlaylistData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [allUsers, setAllUsers] = useState<UserSummary[]>([]);
  const [inviteSearch, setInviteSearch] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');

  const [tracks, setTracks] = useState<PlaylistTrackItem[]>([]);
  const [isLoadingTracks, setIsLoadingTracks] = useState(true);
  const [tracksListError, setTracksListError] = useState('');
  const [removingTrackUri, setRemovingTrackUri] = useState<string | null>(null);

  const [isTracksModalOpen, setIsTracksModalOpen] = useState(false);
  const [trackSearch, setTrackSearch] = useState('');
  const [trackResults, setTrackResults] = useState<SpotifyTrackResult[]>([]);
  const [isSearchingTracks, setIsSearchingTracks] = useState(false);
  const [addingTrackUri, setAddingTrackUri] = useState<string | null>(null);
  const [tracksError, setTracksError] = useState('');

  const [isJoining, setIsJoining] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  const isOwner = !!playlist && playlist.ownerId === userId;
  const myMembership = playlist?.members.find((member) => member.userId === userId);
  const canEdit = isOwner || myMembership?.role === 'EDITOR';
  const canJoin = !!playlist && playlist.isPublic && !isOwner && !myMembership;
  const canLeave = !!playlist && !isOwner && !!myMembership;

  const addedTrackUris = useMemo(
    () => new Set(tracks.map((entry) => entry.item?.uri).filter((uri): uri is string => !!uri)),
    [tracks]
  );

  const invitableUsers = useMemo(() => {
    if (!playlist) return [];

    const excludedIds = new Set([playlist.ownerId, ...playlist.members.map((member) => member.userId)]);
    const normalizedSearch = inviteSearch.trim().toLowerCase();

    return allUsers
      .filter((candidate) => !excludedIds.has(candidate.id))
      .filter((candidate) => {
        if (!normalizedSearch) return true;
        return (
          candidate.email.toLowerCase().includes(normalizedSearch) ||
          (candidate.name ?? '').toLowerCase().includes(normalizedSearch)
        );
      });
  }, [allUsers, inviteSearch, playlist]);

  const loadPlaylist = async () => {
    if (!Number.isFinite(playlistId)) {
      setError('Invalid playlist id.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const data = await getPlaylist(playlistId);
      setPlaylist(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this playlist.');
      setPlaylist(null);
    } finally {
      setIsLoading(false);
    }
  };

  const loadTracks = async () => {
    if (!Number.isFinite(playlistId)) {
      setIsLoadingTracks(false);
      return;
    }

    setIsLoadingTracks(true);
    setTracksListError('');

    try {
      const response = await getPlaylistTracks(playlistId);
      setTracks(response.items.filter((entry) => entry.item !== null));
    } catch (err) {
      setTracksListError(err instanceof Error ? err.message : 'Unable to load tracks.');
      setTracks([]);
    } finally {
      setIsLoadingTracks(false);
    }
  };

  useEffect(() => {
    void loadPlaylist();
    void loadTracks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlistId]);

  useEffect(() => {
    if (!Number.isFinite(playlistId)) return;

    const closeStream = openPlaylistStream(playlistId, (event) => {
      if (event.type === 'tracks_updated') {
        void loadTracks();
      } else if (event.type === 'members_updated' || event.type === 'playlist_updated') {
        void loadPlaylist();
      } else if (event.type === 'playlist_deleted') {
        history.push('/home');
      }
    });

    return () => closeStream();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlistId]);

  const handleJoin = async () => {
    if (!playlist) return;
    setIsJoining(true);
    setError('');

    try {
      await joinPlaylist(playlist.id);
      await loadPlaylist();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join this playlist.');
    } finally {
      setIsJoining(false);
    }
  };

  const handleLeave = () => {
    if (!playlist) return;

    void presentAlert({
      header: 'Leave playlist',
      message: `Leave "${playlist.name}"? You can rejoin later if it stays public.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Leave',
          role: 'destructive',
          handler: () => {
            void (async () => {
              setIsLeaving(true);
              setError('');

              try {
                await leavePlaylist(playlist.id);
                history.push('/home');
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to leave this playlist.');
              } finally {
                setIsLeaving(false);
              }
            })();
          }
        }
      ]
    });
  };

  const openEditModal = () => {
    if (!playlist) return;
    setEditName(playlist.name);
    setEditIsPublic(playlist.isPublic);
    setEditError('');
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!playlist) return;
    const trimmedName = editName.trim();

    if (!trimmedName) {
      setEditError('Please enter a playlist name.');
      return;
    }

    setIsSaving(true);
    setEditError('');

    try {
      const updated = await updatePlaylist(playlist.id, { name: trimmedName, isPublic: editIsPublic });
      setPlaylist(updated);
      setIsEditModalOpen(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update this playlist.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePlaylist = () => {
    if (!playlist) return;

    void presentAlert({
      header: 'Delete playlist',
      message: `Delete "${playlist.name}"? This cannot be undone.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            void (async () => {
              try {
                await deletePlaylist(playlist.id);
                history.push('/home');
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to delete this playlist.');
              }
            })();
          }
        }
      ]
    });
  };

  const openInviteModal = async () => {
    setInviteError('');
    setInviteSearch('');
    setIsInviteModalOpen(true);

    try {
      const users = await getUsers();
      setAllUsers(users);
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Unable to load users.');
    }
  };

  const handleInvite = async (candidate: UserSummary) => {
    if (!playlist) return;
    setIsInviting(true);
    setInviteError('');

    try {
      await addPlaylistMember(playlist.id, candidate.id, 'VIEWER');
      await loadPlaylist();
      setIsInviteModalOpen(false);
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Unable to add this member.');
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemoveMember = async (memberUserId: string) => {
    if (!playlist) return;

    try {
      await removePlaylistMember(playlist.id, memberUserId);
      await loadPlaylist();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove this member.');
    }
  };

  const handleRoleChange = async (memberUserId: string, role: PlaylistRole) => {
    if (!playlist) return;

    try {
      await updatePlaylistMemberRole(playlist.id, memberUserId, role);
      await loadPlaylist();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update this member role.');
    }
  };

  const openTracksModal = () => {
    setTracksError('');
    setTrackSearch('');
    setTrackResults([]);
    setIsTracksModalOpen(true);
  };

  useEffect(() => {
    if (!isTracksModalOpen || !playlist) return;

    const trimmedQuery = trackSearch.trim();

    if (!trimmedQuery) {
      setTrackResults([]);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setIsSearchingTracks(true);
      setTracksError('');

      searchPlaylistTracks(playlist.id, trimmedQuery)
        .then((response) => setTrackResults(response.tracks?.items ?? []))
        .catch((err) => {
          setTracksError(err instanceof Error ? err.message : 'Unable to search tracks.');
          setTrackResults([]);
        })
        .finally(() => setIsSearchingTracks(false));
    }, 400);

    return () => window.clearTimeout(timeoutId);
  }, [trackSearch, isTracksModalOpen, playlist]);

  const handleAddTrack = async (track: SpotifyTrackResult) => {
    if (!playlist) return;
    setAddingTrackUri(track.uri);
    setTracksError('');

    try {
      await addTrackToPlaylist(playlist.id, track.uri);
      await loadTracks();
    } catch (err) {
      setTracksError(err instanceof Error ? err.message : 'Unable to add this track.');
    } finally {
      setAddingTrackUri(null);
    }
  };

  const handleRemoveTrack = async (trackUri: string) => {
    if (!playlist) return;
    setRemovingTrackUri(trackUri);
    setTracksListError('');

    try {
      await removeTrackFromPlaylist(playlist.id, trackUri);
      await loadTracks();
    } catch (err) {
      setTracksListError(err instanceof Error ? err.message : 'Unable to remove this track.');
    } finally {
      setRemovingTrackUri(null);
    }
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/home" />
          </IonButtons>
          <IonTitle>{playlist?.name ?? 'Playlist'}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="ion-padding">
        {isLoading && (
          <div className="playlist-state">
            <IonSpinner />
          </div>
        )}

        {!isLoading && !!error && (
          <IonText color="danger">
            <p className="playlist-state">{error}</p>
          </IonText>
        )}

        {!isLoading && !error && playlist && (
          <>
            <IonCard>
              <IonCardHeader>
                <div className="playlist-header-row">
                  <IonCardTitle>{playlist.name}</IonCardTitle>
                  <IonBadge color={playlist.isPublic ? 'success' : 'medium'}>
                    {playlist.isPublic ? 'Public' : 'Private'}
                  </IonBadge>
                </div>
              </IonCardHeader>
              <IonCardContent>
                <p className="playlist-owner-line">Owner: {playlist.owner.name ?? playlist.owner.email}</p>
                <a
                  className="playlist-spotify-link"
                  href={`https://open.spotify.com/playlist/${playlist.spotifyPlaylistId}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Spotify <IonIcon icon={openOutline} />
                </a>
                <div className="playlist-actions">
                  {canJoin && (
                    <IonButton size="small" color="primary" disabled={isJoining} onClick={() => void handleJoin()}>
                      {isJoining ? 'Joining...' : 'Join'}
                    </IonButton>
                  )}
                  {canLeave && (
                    <IonButton size="small" color="medium" disabled={isLeaving} onClick={handleLeave}>
                      {isLeaving ? 'Leaving...' : 'Leave'}
                    </IonButton>
                  )}
                  {canEdit && (
                    <IonButton size="small" onClick={openEditModal}>
                      Edit
                    </IonButton>
                  )}
                  {canEdit && (
                    <IonButton size="small" color="secondary" onClick={openTracksModal}>
                      Add tracks
                    </IonButton>
                  )}
                  {isOwner && (
                    <IonButton size="small" color="danger" onClick={handleDeletePlaylist}>
                      Delete
                    </IonButton>
                  )}
                </div>
              </IonCardContent>
            </IonCard>

            <IonCard>
              <IonCardHeader>
                <IonCardTitle>Tracks</IonCardTitle>
              </IonCardHeader>
              <IonCardContent>
                {isLoadingTracks && <p className="home-message">Loading tracks...</p>}
                {!isLoadingTracks && !!tracksListError && (
                  <IonText color="danger">
                    <p className="home-message">{tracksListError}</p>
                  </IonText>
                )}
                {!isLoadingTracks && !tracksListError && (
                  <IonList>
                    {tracks.length === 0 && (
                      <IonItem lines="none">
                        <IonLabel>
                          <p>No tracks yet.</p>
                        </IonLabel>
                      </IonItem>
                    )}
                    {tracks.map((entry, index) => (
                      <IonItem key={`${entry.item?.id}-${index}`}>
                        <IonLabel>
                          <h2>{entry.item?.name}</h2>
                          <p>
                            {entry.item?.artists.map((artist) => artist.name).join(', ')}
                            {entry.item?.album?.name ? ` — ${entry.item.album.name}` : ''}
                          </p>
                        </IonLabel>
                        {canEdit && entry.item && (
                          <IonButton
                            fill="clear"
                            color="danger"
                            disabled={removingTrackUri === entry.item.uri}
                            onClick={() => void handleRemoveTrack(entry.item!.uri)}
                          >
                            <IonIcon icon={trashOutline} />
                          </IonButton>
                        )}
                      </IonItem>
                    ))}
                  </IonList>
                )}
              </IonCardContent>
            </IonCard>

            <IonCard>
              <IonCardHeader>
                <div className="playlist-header-row">
                  <IonCardTitle>Members</IonCardTitle>
                  {isOwner && (
                    <IonButton size="small" onClick={() => void openInviteModal()}>
                      Invite
                    </IonButton>
                  )}
                </div>
              </IonCardHeader>
              <IonCardContent>
                <IonList>
                  {playlist.members.length === 0 && (
                    <IonItem lines="none">
                      <IonLabel>
                        <p>No members yet.</p>
                      </IonLabel>
                    </IonItem>
                  )}
                  {playlist.members.map((member) => (
                    <IonItem key={member.id}>
                      <IonLabel>
                        <h2>{member.user.name ?? member.user.email}</h2>
                        <p>{member.user.email}</p>
                      </IonLabel>
                      {isOwner ? (
                        <>
                          <IonSelect
                            value={member.role}
                            onIonChange={(event) =>
                              void handleRoleChange(member.userId, event.detail.value as PlaylistRole)
                            }
                          >
                            <IonSelectOption value="VIEWER">Viewer</IonSelectOption>
                            <IonSelectOption value="EDITOR">Editor</IonSelectOption>
                          </IonSelect>
                          <IonButton
                            fill="clear"
                            color="danger"
                            onClick={() => void handleRemoveMember(member.userId)}
                          >
                            <IonIcon icon={trashOutline} />
                          </IonButton>
                        </>
                      ) : (
                        <IonBadge color={member.role === 'EDITOR' ? 'primary' : 'medium'}>
                          {member.role}
                        </IonBadge>
                      )}
                    </IonItem>
                  ))}
                </IonList>
              </IonCardContent>
            </IonCard>
          </>
        )}

        <IonModal isOpen={isEditModalOpen} onDidDismiss={() => setIsEditModalOpen(false)}>
          <IonHeader>
            <IonToolbar>
              <IonTitle>Edit Playlist</IonTitle>
              <IonButtons slot="end">
                <IonButton onClick={() => setIsEditModalOpen(false)}>Close</IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <IonInput
              label="Playlist name"
              labelPlacement="stacked"
              value={editName}
              onIonInput={(event) => setEditName(event.detail.value ?? '')}
            />
            <IonItem lines="none" className="playlist-visibility-toggle">
              <IonLabel>Public playlist</IonLabel>
              <IonToggle
                checked={editIsPublic}
                onIonChange={(event) => setEditIsPublic(event.detail.checked)}
              />
            </IonItem>
            {!!editError && (
              <IonText color="danger">
                <p>{editError}</p>
              </IonText>
            )}
            <IonButton expand="block" onClick={() => void handleSaveEdit()} disabled={isSaving}>
              {isSaving ? 'Saving...' : 'Save'}
            </IonButton>
          </IonContent>
        </IonModal>

        <IonModal isOpen={isInviteModalOpen} onDidDismiss={() => setIsInviteModalOpen(false)}>
          <IonHeader>
            <IonToolbar>
              <IonTitle>Invite a member</IonTitle>
              <IonButtons slot="end">
                <IonButton onClick={() => setIsInviteModalOpen(false)}>Close</IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <IonSearchbar
              value={inviteSearch}
              onIonInput={(event) => setInviteSearch(event.detail.value ?? '')}
              placeholder="Search by name or email"
            />
            {!!inviteError && (
              <IonText color="danger">
                <p>{inviteError}</p>
              </IonText>
            )}
            <IonList>
              {invitableUsers.map((candidate) => (
                <IonItem
                  key={candidate.id}
                  button
                  disabled={isInviting}
                  onClick={() => void handleInvite(candidate)}
                >
                  <IonLabel>
                    <h2>{candidate.name ?? candidate.email}</h2>
                    <p>{candidate.email}</p>
                  </IonLabel>
                </IonItem>
              ))}
              {invitableUsers.length === 0 && (
                <IonItem lines="none">
                  <IonLabel>
                    <p>No matching users.</p>
                  </IonLabel>
                </IonItem>
              )}
            </IonList>
          </IonContent>
        </IonModal>

        <IonModal isOpen={isTracksModalOpen} onDidDismiss={() => setIsTracksModalOpen(false)}>
          <IonHeader>
            <IonToolbar>
              <IonTitle>Add tracks</IonTitle>
              <IonButtons slot="end">
                <IonButton onClick={() => setIsTracksModalOpen(false)}>Close</IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <IonSearchbar
              value={trackSearch}
              onIonInput={(event) => setTrackSearch(event.detail.value ?? '')}
              placeholder="Search a track on Spotify"
            />
            {isSearchingTracks && <p className="home-message">Searching...</p>}
            {!!tracksError && (
              <IonText color="danger">
                <p>{tracksError}</p>
              </IonText>
            )}
            <IonList>
              {trackResults.map((track) => {
                const alreadyAdded = addedTrackUris.has(track.uri);

                return (
                  <IonItem key={track.id}>
                    <IonLabel>
                      <h2>{track.name}</h2>
                      <p>{track.artists.map((artist) => artist.name).join(', ')} — {track.album.name}</p>
                    </IonLabel>
                    <IonButton
                      size="small"
                      color={alreadyAdded ? 'medium' : 'primary'}
                      disabled={alreadyAdded || addingTrackUri === track.uri}
                      onClick={() => void handleAddTrack(track)}
                    >
                      {alreadyAdded ? 'Added' : addingTrackUri === track.uri ? 'Adding...' : 'Add'}
                    </IonButton>
                  </IonItem>
                );
              })}
              {!isSearchingTracks && trackSearch.trim() && trackResults.length === 0 && (
                <IonItem lines="none">
                  <IonLabel>
                    <p>No tracks found.</p>
                  </IonLabel>
                </IonItem>
              )}
            </IonList>
          </IonContent>
        </IonModal>
      </IonContent>
    </IonPage>
  );
};

export default Playlist;
