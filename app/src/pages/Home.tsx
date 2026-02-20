import { IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import './Home.css';

const Home: React.FC = () => {
  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Music Room</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <div>HELLO</div>
      </IonContent>
    </IonPage>
  );
};

export default Home;
