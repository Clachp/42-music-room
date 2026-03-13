import { IonButton, IonCard, IonCardHeader, IonCardSubtitle, IonCardTitle, IonContent, IonIcon, IonItem, IonLabel, IonList, IonPage } from '@ionic/react';
import { arrowUpOutline, arrowDownOutline, addOutline, add } from 'ionicons/icons';
import './Room.css';
import Header from '../../shared/components/header/Header';

const Room: React.FC = () => {

  let voteNb = 5;
  let songName = 'The Anthem'

  return (
    <IonPage>
      <Header />
      <IonContent fullscreen className="ion-padding">
        <div className='ion-padding'>You have {voteNb} votes remaining</div>
        <div className='ion-display-flex ion-justify-content-center'>
          <IonButton className='ion-padding' color='warning'>
            <IonIcon icon={addOutline} className='ion-padding-end'/>
            Propose a song
          </IonButton>
        </div>
        <IonCard>
          <IonCardSubtitle className='ion-padding'>
            Currently playing : 
          </IonCardSubtitle>
          <IonCardHeader>
            <IonCardTitle>My Room</IonCardTitle>
          </IonCardHeader>
        </IonCard>
        <IonList>
          <IonItem>
            <IonLabel>
              <div className='list-item'>
                {songName}
                <div>
                  <IonButton color='dark'>
                    <IonIcon icon={arrowUpOutline} />
                  </IonButton>
                  <IonButton color='dark'>
                    <IonIcon icon={arrowDownOutline} />
                  </IonButton>
                </div>
              </div>
            </IonLabel>
          </IonItem>
          <IonItem>
            <IonLabel>Mega Man X</IonLabel>
          </IonItem>
          <IonItem>
            <IonLabel>The Legend of Zelda</IonLabel>
          </IonItem>
          <IonItem>
            <IonLabel>Pac-Man</IonLabel>
          </IonItem>
          <IonItem>
            <IonLabel>Super Mario World</IonLabel>
          </IonItem>
        </IonList>
      </IonContent>
    </IonPage>
  );
};

export default Room;
