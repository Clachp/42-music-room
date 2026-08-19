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
  useIonRouter
} from '@ionic/react';
import { useEffect, useState } from 'react';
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

  useEffect(() => {
    void loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

                {!!profile.location && profile.locationVisibility === 'PUBLIC' && (
                  <IonItem>
                    <IonLabel color="medium">Location</IonLabel>
                    <IonText slot="end">{profile.location}</IonText>
                  </IonItem>
                )}

                {profile.musicPreferences.length > 0 && profile.musicPreferencesVisibility === 'PUBLIC' && (
                  <IonItem>
                    <IonLabel color="medium">Music preferences</IonLabel>
                    <div className="profile-genre-chips">
                      {profile.musicPreferences.map((genre) => (
                        <IonChip key={genre}>
                          <IonLabel>{genre}</IonLabel>
                        </IonChip>
                      ))}
                    </div>
                  </IonItem>
                )}

                {!!profile.room && profile.roomVisibility === 'PUBLIC' && (
                  <IonItem>
                    <IonLabel color="medium">Room</IonLabel>
                    <IonText slot="end">{profile.room.name}</IonText>
                  </IonItem>
                )}


                {profile.playlists.length > 0 && profile.playlistsVisibility === 'PUBLIC' && (
                  <div>
                    <IonLabel color="medium">Playlists</IonLabel>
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

                {profile.friends.length > 0 && profile.friendsVisibility === 'PUBLIC' && (
                  <div>
                    <IonText color="medium" className="margin-left-16">
                      Friends
                    </IonText>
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
          </div>
        )}

      </IonContent>
    </IonPage>
  );
};

export default Profile;
