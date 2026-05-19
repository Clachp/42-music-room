import { IonContent, IonPage } from "@ionic/react"

const NotFound: React.FC = () => {

    return (
        <IonPage>
            <IonContent fullscreen className="ion-padding">
                <div>404 not found</div>
            </IonContent>
        </IonPage>
    )
}

export default NotFound;