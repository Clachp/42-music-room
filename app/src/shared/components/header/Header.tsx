import { IonContent, IonHeader, IonButton, IonIcon, IonButtons, IonTitle, IonToolbar, IonPopover, IonList, IonItem } from '@ionic/react';
import { personCircleOutline } from 'ionicons/icons';

const Header: React.FC = () => {
  return (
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
  );
};

export default Header;
