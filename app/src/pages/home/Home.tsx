import { IonContent, IonHeader, IonButton, IonIcon, IonButtons, IonPage, IonTitle, IonToolbar, IonCard, IonCardTitle, IonCardHeader, IonCardSubtitle, IonCardContent, IonList, IonLabel, IonItem, IonSegment, IonSegmentButton, IonSegmentContent, IonSegmentView, IonSearchbar, IonPopover } from '@ionic/react';
import './Home.css';
import { personCircleOutline, addOutline } from 'ionicons/icons';
import { useHistory } from "react-router-dom";


const Home: React.FC = () => {

  const history = useHistory();

  const goToRoom = () => {
    history.push("/room");
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle slot='start'>Music Room</IonTitle>
          <IonButtons slot='end'>
            <IonButton id="popover-button">
              <IonIcon size='large' icon={personCircleOutline} />
            </IonButton>
            <IonPopover trigger="popover-button" dismissOnSelect={true}>
              <IonContent>
                <IonList>
                  <IonItem button={true}>
                    User Settings
                  </IonItem>
                  <IonItem button={true}>
                    Disconnect
                  </IonItem>
                </IonList>
              </IonContent>
            </IonPopover>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen className="ion-padding">
        <div className='home-container'>
          <div className='left-home-container'>
            <IonCard button={true} routerLink='/room'>
              <IonCardHeader>
                <IonCardTitle>My Room</IonCardTitle>
              </IonCardHeader>
              <IonCardContent>Vote with friends on the waiting list</IonCardContent>
            </IonCard>
            <IonCard>
              <IonCardHeader>
                <IonCardTitle>
                  <div className='playlist-card-header'>
                    Playlist colaboration
                    <IonButton color='dark'>
                      <IonIcon icon={addOutline} />
                    </IonButton>
                  </div>
                </IonCardTitle>
              </IonCardHeader>
              <IonCardContent>
                    <IonList>
                      <IonItem>
                        <IonLabel>Pokémon Yellow</IonLabel>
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
              </IonCardContent>
            </IonCard>
          </div>
          <div className='right-home-container'>
            <IonCard>
                <IonCardHeader>
                  <IonCardTitle>Search</IonCardTitle>
                  <IonCardSubtitle>Search for public rooms and collaborative playlists</IonCardSubtitle>
                </IonCardHeader>
                <div className='separator'></div>
                <IonSegment value="first">
                  <IonSegmentButton value="first" contentId="first">
                    <IonLabel>Rooms</IonLabel>
                  </IonSegmentButton>
                  <IonSegmentButton value="second" contentId="second">
                    <IonLabel>Playlists</IonLabel>
                  </IonSegmentButton>
                </IonSegment>
                <IonSegmentView>
                  <IonSegmentContent id="first">
                    <IonSearchbar></IonSearchbar>
                    <IonList>
                      <IonItem>
                        <IonLabel>Pokémon Yellow</IonLabel>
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
                  </IonSegmentContent>
                  <IonSegmentContent id="second">
                    <IonSearchbar></IonSearchbar>
                    <IonList>
                      <IonItem>
                        <IonLabel>Pokémon Yellow</IonLabel>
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
                  </IonSegmentContent>
                </IonSegmentView>
            </IonCard>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Home;
