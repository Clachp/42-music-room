import { IonContent, IonHeader, IonButton, IonIcon, IonSearchbar, IonButtons, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import './Home.css';
import { menuOutline } from 'ionicons/icons';


const Home: React.FC = () => {
  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonButton><IonIcon icon={menuOutline} /></IonButton>
          </IonButtons>
          <IonTitle slot='start'>Music Room</IonTitle>
          <IonSearchbar slot="start" />
          <IonButtons slot="end">
            <IonButton>signup</IonButton>
            <IonButton>login</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="ion-padding">
        <div>HELLO</div>
      </IonContent>
    </IonPage>
  );
};

export default Home;
