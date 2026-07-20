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
      setError('Lien de vérification invalide.');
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
          setUser(user);          // emailVerified: true vient du refresh DB
          history.replace('/home');
        } else {
          await presentToast({
            message: 'Email vérifié ! Connectez-vous pour continuer.',
            duration: 4000,
            color: 'success',
            position: 'top',
          });
          history.replace('/login');
        }
      })
      .catch(() => setError('Une erreur est survenue.'));
  }, []);

  if (error) {
    return (
      <IonPage>
        <IonContent className="ion-padding">
          <p style={{ color: 'red' }}>{error}</p>
          <a href="/login">Se connecter</a>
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
