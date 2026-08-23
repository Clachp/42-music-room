import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonChip,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonSpinner,
  IonText,
  IonTitle,
  IonToggle,
  IonToolbar,
  useIonRouter
} from '@ionic/react';
import { closeCircleOutline } from 'ionicons/icons';
import { useEffect, useState, type DragEvent } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocation, useParams } from 'react-router-dom';
import './Profile.css';
import {
  getTopArtists,
  getProfile,
  updateProfile,
  type Profile as ProfileData
} from '@services/Profile.service';
import profileSchemas, { type UpdateProfileInput } from '@shared/validations/profile.schema';
import { useSpotifySession } from '@context/SpotifySessionContext';
import { getErrorMessage } from '@services/apiFetch';

const buildDefaultValues = (data: ProfileData): UpdateProfileInput => ({
  name: data.name ?? '',
  location: data.location ?? '',
  musicPreferences: data.musicPreferences,
  locationVisibility: data.locationVisibility,
  musicPreferencesVisibility: data.musicPreferencesVisibility,
  roomVisibility: data.roomVisibility,
  playlistsVisibility: data.playlistsVisibility,
  friendsVisibility: data.friendsVisibility
});

type GenreChipPickerProps = {
  availableGenres: string[];
  selected: string[];
  onChange: (next: string[]) => void;
};

const GenreChipPicker: React.FC<GenreChipPickerProps> = ({ availableGenres, selected, onChange }) => {
  const unselectedGenres = availableGenres.filter((genre) => !selected.includes(genre));

  const addGenre = (genre: string) => {
    if (selected.includes(genre)) return;
    onChange([...selected, genre]);
  };

  const removeGenre = (genre: string) => {
    onChange(selected.filter((existing) => existing !== genre));
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const genre = event.dataTransfer.getData('text/plain');
    if (genre) addGenre(genre);
  };

  return (
    <div className="profile-genre-picker">
      <div
        className="profile-genre-dropzone"
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
      >
        {selected.length === 0 && (
          <p className="profile-genre-placeholder">Drag genres here, or tap one below to add it.</p>
        )}
        {selected.map((genre) => (
          <IonChip key={genre} onClick={() => removeGenre(genre)}>
            <IonLabel>{genre}</IonLabel>
            <IonIcon icon={closeCircleOutline} />
          </IonChip>
        ))}
      </div>
      <div className="profile-genre-available">
        {unselectedGenres.map((genre) => (
          <IonChip
            key={genre}
            draggable
            onDragStart={(event) => event.dataTransfer.setData('text/plain', genre)}
            onClick={() => addGenre(genre)}
          >
            <IonLabel>{genre}</IonLabel>
          </IonChip>
        ))}
      </div>
    </div>
  );
};

const Profile: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const location = useLocation();
  const router = useIonRouter();
  const { spotifySession } = useSpotifySession();

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [isEditing, setIsEditing] = useState(
    new URLSearchParams(location.search).get('edit') === 'true'
  );
  const [saveError, setSaveError] = useState('');

  const [availableGenres, setAvailableGenres] = useState<string[]>([]);
  const [isLoadingGenres, setIsLoadingGenres] = useState(false);
  const [genresError, setGenresError] = useState('');

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting }
  } = useForm<UpdateProfileInput>({
    resolver: zodResolver(profileSchemas.updateProfile) as Resolver<UpdateProfileInput>,
    mode: 'onTouched'
  });

  const loadProfile = async () => {
    setIsLoading(true);
    setError('');

    try {
      const data = await getProfile(userId);
      setProfile(data);
      reset(buildDefaultValues(data));
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load this profile.'));
      setProfile(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (!isEditing || !spotifySession) return;

    let cancelled = false;
    setIsLoadingGenres(true);
    setGenresError('');

    getTopArtists()
      .then(({ genres }) => {
        if (!cancelled) setAvailableGenres(genres);
      })
      .catch((err) => {
        if (!cancelled) setGenresError(getErrorMessage(err, 'Unable to load Spotify genres.'));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingGenres(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isEditing, spotifySession]);

  const onSubmit = async (data: UpdateProfileInput) => {
    setSaveError('');

    try {
      const updated = await updateProfile(userId, data);
      setProfile(updated);
      reset(buildDefaultValues(updated));
      setIsEditing(false);
    } catch (err) {
      setSaveError(getErrorMessage(err, 'Unable to save your profile right now.'));
    }
  };

  const handleCancelEdit = () => {
    if (!profile) return;
    reset(buildDefaultValues(profile));
    setSaveError('');
    setIsEditing(false);
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/home" />
          </IonButtons>
          <IonTitle>{profile?.name ?? profile?.email ?? 'Profile'}</IonTitle>
          {profile?.isSelf && !isEditing && (
            <IonButtons slot="end">
              <IonButton onClick={() => setIsEditing(true)}>Edit</IonButton>
            </IonButtons>
          )}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="ion-padding">
        {isLoading && (
          <div className="profile-state">
            <IonSpinner />
          </div>
        )}

        {!isLoading && !!error && (
          <IonText color="danger">
            <p className="profile-state">{error}</p>
          </IonText>
        )}

        {!isLoading && !error && profile && !isEditing && (
          <div className="profile-page">
            <div className="profile-card">
              <h1>{profile.name ?? profile.email}</h1>

              <div className="profile-section">
                <p className="profile-field-label">Email</p>
                <p>{profile.email}</p>

                {!!profile.location && (
                  <>
                    <p className="profile-field-label">Location</p>
                    <p>{profile.location}</p>
                  </>
                )}

                {profile.musicPreferences.length > 0 && (
                  <>
                    <p className="profile-field-label">Music preferences</p>
                    <div className="profile-genre-chips">
                      {profile.musicPreferences.map((genre) => (
                        <IonChip key={genre}>
                          <IonLabel>{genre}</IonLabel>
                        </IonChip>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {!!profile.room && (
                <div className="profile-section">
                  <p className="profile-field-label">Room</p>
                  <IonList>
                    <IonItem button={true} onClick={() => router.push(`/room/${profile.room!.id}`, 'forward')}>
                      <IonLabel>{profile.room.name}</IonLabel>
                    </IonItem>
                  </IonList>
                </div>
              )}

              {profile.playlists.length > 0 && (
                <div className="profile-section">
                  <p className="profile-field-label">Playlists</p>
                  <IonList>
                    {profile.playlists.map((playlist) => (
                      <IonItem
                        key={playlist.id}
                        button={true}
                        onClick={() => router.push(`/playlist/${playlist.id}`, 'forward')}
                      >
                        <IonLabel>{playlist.name}</IonLabel>
                      </IonItem>
                    ))}
                  </IonList>
                </div>
              )}

              {profile.friends.length > 0 && (
                <div className="profile-section">
                  <p className="profile-field-label">Friends</p>
                  <IonList>
                    {profile.friends.map((friend) => (
                      <IonItem key={friend.id}>
                        <IonLabel>{friend.name ?? 'Unnamed user'}</IonLabel>
                      </IonItem>
                    ))}
                  </IonList>
                </div>
              )}
            </div>
          </div>
        )}

        {!isLoading && !error && profile && isEditing && (
          <div className="profile-page">
            <div className="profile-card">
              <form className="profile-form" onSubmit={handleSubmit(onSubmit)}>
                <Controller
                  control={control}
                  name="name"
                  render={({ field, fieldState }) => (
                    <div>
                      <p>Name</p>
                      <IonInput
                        fill="outline"
                        class="custom"
                        className={fieldState.error ? 'ion-invalid ion-touched' : 'ion-valid'}
                        value={field.value}
                        errorText={fieldState.error?.message}
                        onIonInput={(event) => field.onChange(event.detail.value ?? '')}
                        onIonBlur={field.onBlur}
                      />
                    </div>
                  )}
                />

                <div>
                  <p>Location</p>
                  <Controller
                    control={control}
                    name="location"
                    render={({ field, fieldState }) => (
                      <IonInput
                        fill="outline"
                        class="custom"
                        className={fieldState.error ? 'ion-invalid ion-touched' : 'ion-valid'}
                        value={field.value}
                        errorText={fieldState.error?.message}
                        onIonInput={(event) => field.onChange(event.detail.value ?? '')}
                        onIonBlur={field.onBlur}
                      />
                    )}
                  />
                  <Controller
                    control={control}
                    name="locationVisibility"
                    render={({ field }) => (
                      <div className="profile-toggle-row">
                        <p>Public</p>
                        <IonToggle
                          checked={field.value === 'PUBLIC'}
                          onIonChange={(event) => field.onChange(event.detail.checked ? 'PUBLIC' : 'FRIENDS_ONLY')}
                        />
                      </div>
                    )}
                  />
                </div>

                <div>
                  <div className="profile-genre-header">
                    <p>Music preferences</p>
                    <Controller
                      control={control}
                      name="musicPreferencesVisibility"
                      render={({ field }) => (
                        <div className="profile-toggle-row">
                          <p>Public</p>
                          <IonToggle
                            checked={field.value === 'PUBLIC'}
                            onIonChange={(event) => field.onChange(event.detail.checked ? 'PUBLIC' : 'FRIENDS_ONLY')}
                          />
                        </div>
                      )}
                    />
                  </div>

                  {!spotifySession && (
                    <p className="profile-genre-placeholder">
                      Connect your Spotify account in User Settings to set your music preferences.
                    </p>
                  )}

                  {!!spotifySession && isLoadingGenres && <p className="profile-inline-message">Loading genres...</p>}

                  {!!spotifySession && !isLoadingGenres && !!genresError && (
                    <IonText color="danger">
                      <p className="profile-inline-message">{genresError}</p>
                    </IonText>
                  )}

                  {!!spotifySession && !isLoadingGenres && !genresError && (
                    <Controller
                      control={control}
                      name="musicPreferences"
                      render={({ field, fieldState }) => (
                        <>
                          <GenreChipPicker
                            availableGenres={availableGenres}
                            selected={field.value}
                            onChange={field.onChange}
                          />
                          {!!fieldState.error && (
                            <IonText color="danger">
                              <p className="profile-inline-message">{fieldState.error.message}</p>
                            </IonText>
                          )}
                        </>
                      )}
                    />
                  )}
                </div>

                <Controller
                  control={control}
                  name="roomVisibility"
                  render={({ field }) => (
                    <div className="profile-toggle-row">
                      <p>Room</p>
                      <IonToggle
                        checked={field.value === 'PUBLIC'}
                        onIonChange={(event) => field.onChange(event.detail.checked ? 'PUBLIC' : 'FRIENDS_ONLY')}
                      >public</IonToggle>
                    </div>
                  )}
                />

                <Controller
                  control={control}
                  name="playlistsVisibility"
                  render={({ field }) => (
                    <div className="profile-toggle-row">
                      <p>Playlists</p>
                      <IonToggle
                        checked={field.value === 'PUBLIC'}
                        onIonChange={(event) => field.onChange(event.detail.checked ? 'PUBLIC' : 'FRIENDS_ONLY')}
                      >public</IonToggle>
                    </div>
                  )}
                />

                <Controller
                  control={control}
                  name="friendsVisibility"
                  render={({ field }) => (
                    <div className="profile-toggle-row">
                      <p>Friends</p>
                      <IonToggle
                        checked={field.value === 'PUBLIC'}
                        onIonChange={(event) => field.onChange(event.detail.checked ? 'PUBLIC' : 'FRIENDS_ONLY')}
                      >public</IonToggle>
                    </div>
                  )}
                />

                {!!saveError && (
                  <IonText color="danger">
                    <p className="profile-inline-message">{saveError}</p>
                  </IonText>
                )}

                <div className="profile-edit-actions">
                  <IonButton type="button" fill="outline" onClick={handleCancelEdit} disabled={isSubmitting}>
                    Cancel
                  </IonButton>
                  <IonButton type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Saving...' : 'Save'}
                  </IonButton>
                </div>
              </form>
            </div>
          </div>
        )}
      </IonContent>
    </IonPage>
  );
};

export default Profile;
