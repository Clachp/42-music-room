import { useEffect, useState } from 'react';
import { IonContent, IonPage, IonSpinner, useIonToast } from '@ionic/react';
import { useLocation, useHistory } from 'react-router-dom';
import { activateUser, getMe } from '@services/Authentication.service';
import { useAuth } from '@context/AuthContext';

export default function VerifyEmail() {
  const [error, setError] = useState<string | null>(null);
  const { setUser } = useAuth();
  const location = useLocation();
  const history = useHistory();
  const [presentToast] = useIonToast();

  useEffect(() => {
    const token = new URLSearchParams(location.search).get('token');
    if (!token) {
      setError('Invalid verification link.');
      return;
    }

    activateUser(token)
      .then(async (result) => {
        if ('error' in result) {
          setError(result.error);
          return;
        }
        const user = await getMe();
        if (user) {
          setUser(user);
          history.replace('/home');
        } else {
          await presentToast({
            message: 'Email verified! Log in to continue.',
            duration: 4000,
            color: 'success',
            position: 'top',
          });
          history.replace('/login');
        }
      })
      .catch(() => setError('An error occurred.'));
  }, []);

  if (error) {
    return (
      <IonPage>
        <IonContent className="ion-padding">
          <p style={{ color: 'red' }}>{error}</p>
          <a href="/login">Log in</a>
        </IonContent>
      </IonPage>
    );
  }

  return (
    <IonPage>
      <IonContent className="ion-padding">
        <IonSpinner />
      </IonContent>
    </IonPage>
  );
}
