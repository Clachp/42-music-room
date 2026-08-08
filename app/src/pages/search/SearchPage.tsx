import { IonContent, IonPage } from '@ionic/react';
import Header from '@components/header/Header';
import SearchPanel from '@components/search-panel/SearchPanel';
import './SearchPage.css';

const SearchPage: React.FC = () => (
  <IonPage>
    <Header title="Search" showBackButton backHref="/home" />
    <IonContent fullscreen className="ion-padding">
      <SearchPanel />
    </IonContent>
  </IonPage>
);

export default SearchPage;
