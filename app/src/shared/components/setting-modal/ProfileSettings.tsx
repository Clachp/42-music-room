import { useAuth } from "@/context/AuthContext";
import { useSpotifySession } from "@/context/SpotifySessionContext";
import { getErrorMessage } from "@/services/apiFetch";
import { getTopArtists, getProfile, updateProfile, type Profile as ProfileData } from "@/services/Profile.service";
import { reverseGeocode } from "@/services/Geo.service";
import { getCurrentCoordinates } from "@/services/geolocation";
import { zodResolver } from "@hookform/resolvers/zod";
import { IonButton, IonChip, IonIcon, IonItem, IonLabel, IonNote, IonText, IonToggle, useIonToast } from "@ionic/react";
import profileSchemas, { UpdateProfileInput } from "@shared/validations/profile.schema";
import { closeCircleOutline, locateOutline, personCircleOutline } from "ionicons/icons";
import { useEffect, useState, type DragEvent } from "react";
import { Controller, Resolver, useForm } from "react-hook-form";
import { useDeviceInfo } from "@/shared/hooks/useDeviceInfo";
import "./ProfileSettings.css";

type GenreChipPickerProps = {
    availableGenres: string[];
    selected: string[];
    onChange: (next: string[]) => void;
};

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
        <div className="profile-settings-genre-picker">
            <div
                className="profile-settings-genre-dropzone"
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleDrop}
            >
                {selected.length === 0 && (
                    <p className="profile-settings-genre-placeholder">Drag genres here, or tap one below to add it.</p>
                )}
                {selected.map((genre) => (
                    <IonChip key={genre} onClick={() => removeGenre(genre)}>
                        <IonLabel>{genre}</IonLabel>
                        <IonIcon icon={closeCircleOutline} />
                    </IonChip>
                ))}
            </div>
            <div className="profile-settings-genre-available">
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

type ProfileSettingsProps = {
    goToProfilePage: () => void;
    isModalOpen: boolean;
    onDirtyChange?: (isDirty: boolean) => void;
};

const ProfileSettings: React.FC<ProfileSettingsProps> = ({ goToProfilePage, isModalOpen, onDirtyChange }) => {
    const { user } = useAuth();
    const deviceInfo = useDeviceInfo();
    const [formError, setFormError] = useState<string | null>(null);
    const { spotifySession } = useSpotifySession();
    const [availableGenres, setAvailableGenres] = useState<string[]>([]);
    const [isLoadingGenres, setIsLoadingGenres] = useState(false);
    const [genresError, setGenresError] = useState('');
    const [isLocating, setIsLocating] = useState(false);
    const [locationError, setLocationError] = useState('');
    const [loadedProfile, setLoadedProfile] = useState<ProfileData | null>(null);
    const [presentToast] = useIonToast();

    const {
        control,
        handleSubmit,
        reset,
        formState: { isDirty },
    } = useForm<UpdateProfileInput>({
        resolver: zodResolver(profileSchemas.updateProfile) as Resolver<UpdateProfileInput>,
        mode: 'onTouched',
        defaultValues: {
            name: '',
            location: '',
            musicPreferences: [],
            locationVisibility: 'FRIENDS_ONLY',
            musicPreferencesVisibility: 'FRIENDS_ONLY',
            roomVisibility: 'FRIENDS_ONLY',
            playlistsVisibility: 'FRIENDS_ONLY',
            friendsVisibility: 'FRIENDS_ONLY',
        }
    });

    useEffect(() => {
        if (!user) return;
        let cancelled = false;

        getProfile(user.id)
            .then((data) => {
                if (!cancelled) {
                    setLoadedProfile(data);
                    reset(buildDefaultValues(data));
                }
            })
            .catch((err) => {
                if (!cancelled) setFormError(getErrorMessage(err, 'Unable to load your profile.'));
            });

        return () => {
            cancelled = true;
        };
    }, [user, reset]);

    useEffect(() => {
        onDirtyChange?.(isDirty);
    }, [isDirty, onDirtyChange]);

    useEffect(() => {
        if (!isModalOpen && loadedProfile) {
            reset(buildDefaultValues(loadedProfile));
            setFormError(null);
        }
    }, [isModalOpen, loadedProfile, reset]);

    useEffect(() => {
        if (!spotifySession) return;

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
    }, [spotifySession]);


    const handleUseMyLocation = async (onChange: (value: string) => void) => {
        setIsLocating(true);
        setLocationError('');

        try {
            const { latitude, longitude } = await getCurrentCoordinates();
            const { location } = await reverseGeocode(latitude, longitude);
            onChange(location);
        } catch (err) {
            setLocationError(getErrorMessage(err, 'Unable to get your location.'));
        } finally {
            setIsLocating(false);
        }
    };

    const onSubmit = async (data: UpdateProfileInput) => {
        setFormError(null);
        if (!user) return;

        try {
            const updated = await updateProfile(user.id, data);
            reset(buildDefaultValues(updated));
            presentToast({
                message: 'Profile updated successfully',
                duration: 1800,
                color: 'success',
                position: 'bottom',
            });
        } catch (err) {
            setFormError(getErrorMessage(err, 'Unable to save your profile right now.'));
        }
    };

    // const handleCancelEdit = () => {
    //     if (!profile) return;
    //     reset(buildDefaultValues(profile));
    //     setFormError(null);
    // };

    return (
        <form className="profile-settings-form" onSubmit={handleSubmit(onSubmit)}>

            {deviceInfo && (
                <IonItem>
                    <IonText color="secondary"> Connected on </IonText>
                    <IonText slot="end" color="medium"> {deviceInfo.model} ({deviceInfo.operatingSystem} {deviceInfo.osVersion})</IonText>
                </IonItem>
            )}

            <Controller
                control={control}
                name="locationVisibility"
                render={({ field }) => (
                    <IonItem>
                        <div className="profile-settings-genre-section">
                            <div className="profile-settings-center-content">
                                {/* <IonIcon size='large' color="secondary" icon={personCircleOutline} slot="icon-only"></IonIcon> */}
                                <IonButton 
                    
                                    title="View my Profile page"
                                    onClick={() => goToProfilePage()}>
                                    View my Profile page

                                </IonButton>
                            </div>
                            <p><strong>Manage the visibility of your profile informations</strong></p>

                            <div className="profile-settings-genre-header">
                                <IonLabel>Location</IonLabel>
                                <div className="profile-settings-toggle-row">
                                    <IonToggle labelPlacement="start"
                                        checked={field.value === 'PUBLIC'}
                                        onIonChange={(event) => field.onChange(event.detail.checked ? 'PUBLIC' : 'FRIENDS_ONLY')}
                                    >public</IonToggle>
                                </div>
                            </div>

                            <Controller
                                control={control}
                                name="location"
                                render={({ field: locationField }) => (
                                    <>
                                        <div className="profile-settings-center-content">
                                            {/* <IonIcon size='large' color="secondary" icon={locateOutline} slot="icon-only"></IonIcon> */}
                                            <IonButton
                                                title="Use my location"
                                                fill="clear"
                                                color="secondary"
                                                disabled={isLocating}
                                                onClick={() => handleUseMyLocation(locationField.onChange)}>
                                                {isLocating ? 'Locating...' : 'Use my location'}
                                            </IonButton>
                                        </div>
                                        {!!locationError ? (
                                            <IonText color="danger">
                                                <p className="profile-settings-inline-message">{locationError}</p>
                                            </IonText>

                                        ) : <IonText color="secondary">
                                            <p className="profile-settings-inline-message">{locationField.value}</p>
                                        </IonText>}
                                    </>
                                )}
                            />
                        </div>
                    </IonItem>
                )}
            />

            <Controller
                control={control}
                name="musicPreferencesVisibility"
                render={({ field }) => (
                    <IonItem>
                        <div className="profile-settings-genre-section">
                            <div className="profile-settings-genre-header space-between">
                                <IonLabel>Music preferences</IonLabel>
                                <div className="profile-settings-toggle-row">
                                    <IonToggle labelPlacement="start"
                                        checked={field.value === 'PUBLIC'}
                                        onIonChange={(event) => field.onChange(event.detail.checked ? 'PUBLIC' : 'FRIENDS_ONLY')}
                                    >public</IonToggle>
                                </div>
                            </div>

                            {!spotifySession && (
                                <IonNote className="profile-settings-genre-placeholder">
                                    Connect your Spotify account in User Settings to set your music preferences.
                                </IonNote>
                            )}

                            {!!spotifySession && isLoadingGenres && <p className="profile-settings-inline-message">Loading genres...</p>}

                            {!!spotifySession && !isLoadingGenres && !!genresError && (
                                <IonText color="danger">
                                    <p className="profile-settings-inline-message">{genresError}</p>
                                </IonText>
                            )}

                            {!!spotifySession && !isLoadingGenres && !genresError && (
                                <Controller
                                    control={control}
                                    name="musicPreferences"
                                    render={({ field: musicPreferencesField, fieldState }) => (
                                        <>
                                            <GenreChipPicker
                                                availableGenres={availableGenres}
                                                selected={musicPreferencesField.value}
                                                onChange={musicPreferencesField.onChange}
                                            />
                                            {!!fieldState.error && (
                                                <IonText color="danger">
                                                    <p className="profile-settings-inline-message">{fieldState.error.message}</p>
                                                </IonText>
                                            )}
                                        </>
                                    )}
                                />
                            )}
                        </div>
                    </IonItem>
                )}
            />

            <Controller
                control={control}
                name="roomVisibility"
                render={({ field }) => (
                    <IonItem>
                        <IonLabel>Room</IonLabel>
                        <div className="profile-settings-toggle-row">
                            <IonToggle labelPlacement="start"
                                checked={field.value === 'PUBLIC'}
                                onIonChange={(event) => field.onChange(event.detail.checked ? 'PUBLIC' : 'FRIENDS_ONLY')}
                            >public</IonToggle>
                        </div>
                    </IonItem>
                )}
            />

            <Controller
                control={control}
                name="playlistsVisibility"
                render={({ field }) => (
                    <IonItem>
                        <IonLabel>Playlists</IonLabel>
                        <div className="profile-settings-toggle-row">
                            <IonToggle labelPlacement="start"
                                checked={field.value === 'PUBLIC'}
                                onIonChange={(event) => field.onChange(event.detail.checked ? 'PUBLIC' : 'FRIENDS_ONLY')}
                            >public</IonToggle>
                        </div>
                    </IonItem>
                )}
            />

            <Controller
                control={control}
                name="friendsVisibility"
                render={({ field }) => (
                    <IonItem>
                        <IonLabel>Friends</IonLabel>
                        <div className="profile-settings-toggle-row">
                            <IonToggle labelPlacement="start"
                                checked={field.value === 'PUBLIC'}
                                onIonChange={(event) => field.onChange(event.detail.checked ? 'PUBLIC' : 'FRIENDS_ONLY')}
                            >public</IonToggle>
                        </div>
                    </IonItem>
                )}
            />

            {!!formError && (
                <IonText color="danger">
                    <p className="profile-settings-inline-message">{formError}</p>
                </IonText>
            )}

            <div className="button-group">
                <IonButton fill="outline" onClick={() => {
                    reset();
                    setFormError(null)
                }}>Cancel</IonButton>
                <IonButton type="submit" disabled={!isDirty}>Save changes</IonButton>
            </div>

        </form>

    )
}

export default ProfileSettings;