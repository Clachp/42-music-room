import {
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
import { useEffect, useMemo, useRef, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { addOutline, openOutline, peopleOutline, settingsOutline, trashOutline } from 'ionicons/icons';
import './Playlist.css';
import { useAuth } from '@context/AuthContext';
import Header from '@components/header/Header';
import SongSearch from '@components/song-search/SongSearch';
import {
  addPlaylistMember,
  deletePlaylist,
  getPlaylist,
  getPlaylistTracks,
  joinPlaylist,
  leavePlaylist,
  openPlaylistStream,
  removePlaylistMember,
  removeTrackFromPlaylist,
  updatePlaylist,
  updatePlaylistMemberRole,
  type Playlist as PlaylistData,
  type PlaylistRole,
  type PlaylistTrackItem
} from '@services/Playlist.service';
import { getUsers, type UserSummary } from '@services/User.service';
import { getErrorMessage } from '@services/apiFetch';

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
  const discardEditConfirmedRef = useRef(false);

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
  const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);

  const [isJoining, setIsJoining] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  const isOwner = !!playlist && playlist.ownerId === userId;
  const myMembership = playlist?.members.find((member) => member.userId === userId);
  const canEdit = isOwner || myMembership?.role === 'EDITOR';
  const canJoin = !!playlist && playlist.isPublic && !isOwner && !myMembership;
  const canLeave = !!playlist && !isOwner && !!myMembership;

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
      setTracksListError(getErrorMessage(err, 'Unable to load tracks.'));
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

  const isEditDirty = !!playlist && (editName.trim() !== playlist.name || editIsPublic !== playlist.isPublic);

  useEffect(() => {
    if (isEditModalOpen) discardEditConfirmedRef.current = false;
  }, [isEditModalOpen]);

  const confirmDiscardEditIfNeeded = async () => {
    if (discardEditConfirmedRef.current) return true;
    if (!isEditDirty) return true;

    return new Promise<boolean>((resolve) => {
      presentAlert({
        header: 'Unsaved changes',
        message: 'You have unsaved changes to this playlist. Discard them?',
        buttons: [
          { text: 'Keep editing', role: 'cancel', handler: () => resolve(false) },
          {
            text: 'Discard changes',
            role: 'destructive',
            handler: () => {
              discardEditConfirmedRef.current = true;
              if (playlist) {
                setEditName(playlist.name);
                setEditIsPublic(playlist.isPublic);
              }
              setEditError('');
              resolve(true);
            }
          }
        ]
      });
    });
  };

  const handleEditModalCloseClick = async () => {
    if (await confirmDiscardEditIfNeeded()) setIsEditModalOpen(false);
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

  const openMembersModal = () => {
    setIsMembersModalOpen(true);
  };

  const openInviteModal = async () => {
    setIsMembersModalOpen(false);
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
    setIsTracksModalOpen(true);
  };

  const handleRemoveTrack = async (trackUri: string) => {
    if (!playlist) return;
    setRemovingTrackUri(trackUri);
    setTracksListError('');

    try {
      await removeTrackFromPlaylist(playlist.id, trackUri);
      await loadTracks();
    } catch (err) {
      setTracksListError(getErrorMessage(err, 'Unable to remove this track.'));
    } finally {
      setRemovingTrackUri(null);
    }
  };

  return (
    <IonPage>
      <Header backHref="/home" showBackButton={true} />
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
            <div className="playlist-title-row">
              <h1 className="playlist-title">{playlist.name}</h1>
              <IonBadge className="playlist-title-badge" color={playlist.isPublic ? 'success' : 'medium'}>
                {playlist.isPublic ? 'Public' : 'Private'}
              </IonBadge>
            </div>

            <div className="playlist-actions">
              {canEdit && (
                <IonButton color="warning" onClick={openTracksModal}>
                  <IonIcon icon={addOutline} slot="start" />
                  Add tracks
                </IonButton>
              )}
              <IonButton color="medium" onClick={openMembersModal}>
                <IonIcon icon={peopleOutline} slot="start" />
                Members
              </IonButton>
              {canEdit && (
                <IonButton color="light" onClick={openEditModal}>
                  <IonIcon icon={settingsOutline} slot="start" />
                  Settings
                </IonButton>
              )}
              {canJoin && (
                <IonButton color="primary" disabled={isJoining} onClick={() => void handleJoin()}>
                  {isJoining ? 'Joining...' : 'Join'}
                </IonButton>
              )}
              {canLeave && (
                <IonButton color="danger" disabled={isLeaving} onClick={handleLeave}>
                  {isLeaving ? 'Leaving...' : 'Leave'}
                </IonButton>
              )}
            </div>

            <IonCard className="playlist-tracks-card">
              <IonCardHeader>
                <div className="playlist-tracks-header">
                  <IonCardTitle>Tracks</IonCardTitle>
                  <a
                    className="playlist-spotify-link"
                    href={`https://open.spotify.com/playlist/${playlist.spotifyPlaylistId}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open in Spotify <IonIcon icon={openOutline} />
                  </a>
                </div>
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
                        <div className="playlist-track-art" slot="start">
                          <img src={entry.item?.album.images[0]?.url ?? ''} alt={entry.item?.name ?? ''} />
                        </div>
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
          </>
        )}

        <IonModal
          isOpen={isEditModalOpen}
          canDismiss={confirmDiscardEditIfNeeded}
          onDidDismiss={() => setIsEditModalOpen(false)}
        >
          <IonHeader>
            <IonToolbar>
              <IonTitle>Settings</IonTitle>
              <IonButtons slot="end">
                <IonButton onClick={() => void handleEditModalCloseClick()}>Close</IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            <div className="playlist-settings-content">
              <IonInput
                fill="outline"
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
              <div className="playlist-edit-actions">
                <IonButton onClick={() => void handleSaveEdit()} disabled={isSaving || !isEditDirty}>
                  {isSaving ? 'Saving...' : 'Save'}
                </IonButton>
                {isOwner && (
                  <IonButton fill="outline" color="danger" onClick={handleDeletePlaylist}>
                    Delete playlist
                  </IonButton>
                )}
              </div>
            </div>
          </IonContent>
        </IonModal>

        <IonModal isOpen={isMembersModalOpen} onDidDismiss={() => setIsMembersModalOpen(false)}>
          <IonHeader>
            <IonToolbar>
              <IonTitle>Members</IonTitle>
              <IonButtons slot="end">
                <IonButton onClick={() => setIsMembersModalOpen(false)}>Close</IonButton>
              </IonButtons>
            </IonToolbar>
          </IonHeader>
          <IonContent className="ion-padding">
            {isOwner && (
              <IonButton expand="block" onClick={() => void openInviteModal()}>
                + Invite a member
              </IonButton>
            )}
            <IonList>
              {playlist?.owner && (
                <IonItem lines="full">
                  <IonLabel>
                    <h2>{playlist.owner.name ?? playlist.owner.email}</h2>
                    <p>{playlist.owner.email}</p>
                  </IonLabel>
                  <IonBadge color="success">Owner</IonBadge>
                </IonItem>
              )}
              {(playlist?.members.length ?? 0) === 0 && (
                <IonItem lines="none">
                  <IonLabel>
                    <p>No members yet.</p>
                  </IonLabel>
                </IonItem>
              )}
              {playlist?.members.map((member) => (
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

        <SongSearch
          isOpen={isTracksModalOpen}
          onClose={() => setIsTracksModalOpen(false)}
          playlistId={playlist?.id}
        />
      </IonContent>
    </IonPage>
  );
};

export default Playlist;
