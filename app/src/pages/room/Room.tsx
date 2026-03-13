import { IonContent, IonPage } from '@ionic/react';
import './Room.css';
import Header from '../../shared/components/header/Header';

const Room: React.FC = () => {
  return (
    <IonPage>
      <Header />
      <IonContent fullscreen className="ion-padding">
        Room Page
      </IonContent>
    </IonPage>
  );
};

export default Room;
