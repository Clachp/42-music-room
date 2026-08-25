import {
  IonAvatar,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonPage,
  IonSearchbar,
  IonSelect,
  IonSelectOption,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { useEffect, useState } from 'react';
import { useHistory } from 'react-router-dom';
import { createDelegation, type DelegationRole } from '@services/Delegation.service';
import { API_BASE_URL } from '@services/types';
import { apiFetch } from '@services/apiFetch';
import { useAuth } from '@context/AuthContext';

interface UserResult {
  id: string;
  name: string | null;
  email: string;
}

interface RoomResult {
  id: number;
  name: string;
}

const DelegationInvite: React.FC = () => {
  const { user } = useAuth();
  const [myRooms, setMyRooms] = useState<RoomResult[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<number | null>(null);
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<DelegationRole>('GUEST');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserResult[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const history = useHistory();

  useEffect(() => {
    if (!user) return;
    apiFetch(`${API_BASE_URL}/rooms?userId=${user.id}`)
      .then((r) => r.json())
      .then((data: unknown) => {
        const rooms = data as RoomResult[];
        setMyRooms(rooms.filter((r) => r !== null));
      })
      .catch(() => setMyRooms([]));
  }, [user]);

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (query.length < 2) { setSearchResults([]); return; }
    try {
      // No server-side search endpoint - /api/users returns everyone and we
      // filter client-side, same as RoomMembersModal.tsx.
      const res = await apiFetch(`${API_BASE_URL}/api/users`);
      const data = await res.json() as UserResult[];
      const q = query.toLowerCase();
      setSearchResults(
        data.filter((u) =>
          u.id !== user?.id && (u.name?.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
        )
      );
    } catch {
      setSearchResults([]);
    }
  };

  const handleCreate = async () => {
    if (!selectedUser || !selectedRoom) { setError('Please select a user and a room'); return; }
    setError('');
    setLoading(true);
    try {
      await createDelegation(selectedUser, selectedRoom, selectedRole);
      history.push('/delegation');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create delegation');
    } finally {
      setLoading(false);
    }
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/delegation" />
          </IonButtons>
          <IonTitle>New Delegation</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        <h3>Select your room to delegate:</h3>
        <IonItem>
          <IonLabel>Room</IonLabel>
          <IonSelect value={selectedRoom} onIonChange={(e) => setSelectedRoom(e.detail.value as number)} placeholder="Select a room">
            {myRooms.map((r) => (
              <IonSelectOption key={r.id} value={r.id}>{r.name}</IonSelectOption>
            ))}
          </IonSelect>
        </IonItem>

        {myRooms.length === 0 && (
          <IonText color="warning"><p>You have no room. Create one first.</p></IonText>
        )}

        <h3 style={{ marginTop: 24 }}>Select a role:</h3>
        <IonItem>
          <IonLabel>Role</IonLabel>
          <IonSelect value={selectedRole} onIonChange={(e) => setSelectedRole(e.detail.value as DelegationRole)}>
            <IonSelectOption value="COHOST">Cohost — full control (play, pause, skip, add tracks)</IonSelectOption>
            <IonSelectOption value="GUEST">Guest — add tracks only</IonSelectOption>
          </IonSelect>
        </IonItem>

        <h3 style={{ marginTop: 24 }}>Select a user to delegate to:</h3>
        <IonSearchbar
          value={searchQuery}
          onIonInput={(e) => void handleSearch(e.detail.value ?? '')}
          placeholder="Search by name or email"
        />

        <IonList style={{ maxHeight: 200, overflow: 'auto' }}>
          {searchResults.map((u) => (
            <IonItem key={u.id} button color={selectedUser === u.id ? 'primary' : undefined} onClick={() => setSelectedUser(u.id)}>
              <IonAvatar slot="start">
                <img src="https://ionicframework.com/docs/img/demos/avatar.svg" alt="" />
              </IonAvatar>
              <IonLabel>
                <h2>{u.name ?? 'No name'}</h2>
                <p>{u.email}</p>
              </IonLabel>
            </IonItem>
          ))}
          {searchQuery.length >= 2 && searchResults.length === 0 && (
            <IonItem><IonLabel><p>No users found</p></IonLabel></IonItem>
          )}
        </IonList>

        {error && <IonText color="danger"><p>{error}</p></IonText>}

        <IonButton
          expand="block"
          onClick={() => void handleCreate()}
          disabled={loading || !selectedUser || !selectedRoom}
          style={{ marginTop: 24 }}
        >
          {loading ? 'Creating...' : 'Send Delegation'}
        </IonButton>
      </IonContent>
    </IonPage>
  );
};

export default DelegationInvite;
