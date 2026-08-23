import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonChip,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
  useIonRouter,
  useIonViewWillEnter
} from '@ionic/react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import './Profile.css';
import { getProfile, type Profile as ProfileData } from '@services/Profile.service';
import { getErrorMessage } from '@services/apiFetch';

const Profile: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const router = useIonRouter();

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProfile = async () => {
    setIsLoading(true);
    setError('');

    try {
      const data = await getProfile(userId);
      setProfile(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load this profile.'));
      setProfile(null);
    } finally {
      setIsLoading(false);
    }
  };

  const goToProfile = (profileUserId: string) => {
    (document.activeElement as HTMLElement | null)?.blur();
    router.push(`/profile/${profileUserId}`, 'forward');
  };

  const canSee = (visibility: 'PUBLIC' | 'FRIENDS_ONLY') =>
    !!profile && (profile.isFriend || visibility === 'PUBLIC');

  useIonViewWillEnter(() => {
    void loadProfile();
  }, [userId]);

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/home" />
          </IonButtons>
          <IonTitle>{profile?.name ?? profile?.email ?? 'Profile'}</IonTitle>
          {profile?.isSelf && (
            <IonButtons slot="end">
              <IonButton onClick={() => router.push('/home?modal=user-settings', 'forward')}>Edit</IonButton>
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

        {!isLoading && !error && profile && (
          <div className="profile-page">
            <div className="profile-card">
              <h1>{profile.name ?? profile.email}</h1>

              <div className="profile-section">
                <IonItem>
                  <IonLabel color="medium">Email</IonLabel>
                  <IonText>{profile.email}</IonText>
                </IonItem>

                {canSee(profile.locationVisibility) && (
                  <IonItem>
                    <IonLabel color="medium">Location</IonLabel>
                    <IonText slot="end">{profile.location || 'No location'}</IonText>
                  </IonItem>
                )}

                {canSee(profile.musicPreferencesVisibility) && (
                  <div className={profile.musicPreferences.length > 0 ? "flex-column" : "space-between"}>
                    <IonLabel className="margin-left-16" color="medium">Music preferences</IonLabel>
                    {profile.musicPreferences.length > 0 ? (<div className="profile-genre-chips">
                      {profile.musicPreferences.map((genre) => (
                        <IonChip key={genre}>
                          <IonLabel>{genre}</IonLabel>
                        </IonChip>
                      ))}
                    </div>) : (<IonText slot="end">No music preferences</IonText>)}
                  </div>
                )}

                {canSee(profile.roomVisibility) && (
                  <IonItem>
                    <IonLabel color="medium">Room</IonLabel>
                    <IonText slot="end">{profile.room?.name ?? 'No room'}</IonText>
                  </IonItem>
                )}


                {canSee(profile.playlistsVisibility) && (
                  <div className={profile.playlists.length > 0 ? "flex-column" : "space-between"}>
                    <IonLabel color="medium" className="margin-left-16">
                      Playlists
                    </IonLabel>
                    {profile.playlists.length > 0 ? (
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
                    ) : (
                      <IonText slot="end">No playlists</IonText>
                    )}
                  </div>
                )}

                {canSee(profile.friendsVisibility) && (
                  <div className={profile.friends.length > 0 ? "flex-column" : "space-between"}>
                    <IonText color="medium" className="margin-left-16">
                      Friends
                    </IonText>
                    {profile.friends.length > 0 ? (

                      <IonList>
                        {profile.friends.map((friend) => (
                          <IonItem
                            key={friend.id}
                            button={true}
                            onClick={() => goToProfile(friend.id)}
                          ><IonLabel>{friend.name || friend.email}</IonLabel></IonItem>
                        ))}
                      </IonList>
                    ) : (
                      <IonText slot="end">No friends</IonText>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

      </IonContent>
    </IonPage>
  );
};

export default Profile;
