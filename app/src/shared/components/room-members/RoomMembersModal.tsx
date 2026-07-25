import {
  IonAvatar,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonSearchbar,
  IonSelect,
  IonSelectOption,
  IonText,
  IonTitle,
  IonToggle,
  IonToolbar,
} from '@ionic/react';
import { close, personCircleOutline } from 'ionicons/icons';
import { memo, useCallback, useEffect, useState } from 'react';
import {
  type Delegation,
  type DelegationRole,
  updateDelegationRole,
  revokeDelegation,
  createDelegation,
} from '@services/Delegation.service';
import { API_BASE_URL } from '@services/types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  roomId: number;
  isOwner: boolean;
  isPublic: boolean;
  onVisibilityChange: (next: boolean) => void;
}

interface UserResult {
  id: string;
  name: string | null;
  email: string;
}


const RoomMembersModal: React.FC<Props> = memo(({ isOpen, onClose, roomId, isOwner, isPublic, onVisibilityChange }) => {
  const [delegations, setDelegations] = useState<Delegation[]>([]);
  const [error, setError] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserResult[]>([]);
  const [inviteRole, setInviteRole] = useState<DelegationRole>('GUEST');
  const [inviteLoading, setInviteLoading] = useState(false);
  // const modal = useRef<HTMLIonModalElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/room/${roomId}/members`, { credentials: 'include' });
      if (!res.ok) {
        const body = await res.json() as { error?: string };
        throw new Error(body.error ?? 'Failed to load members');
      }
      const { delegations: data } = await res.json() as { delegations: Delegation[] };
      setDelegations(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load members');
    }
  }, [roomId]);

  useEffect(() => {
    if (isOpen) void load();
  }, [isOpen, load]);

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (query.length < 2) { setSearchResults([]); return; }
    try {
      const res = await fetch(`${API_BASE_URL}/api/users`, { credentials: 'include' });
      if (!res.ok) { setSearchResults([]); return; }
      const data = await res.json() as UserResult[];
      const q = query.toLowerCase();
      setSearchResults(
        Array.isArray(data)
          ? data.filter((u) =>
              u.name?.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
            )
          : []
      );
    } catch {
      setSearchResults([]);
    }
  };

  const handleInvite = async (userId: string) => {
    setInviteLoading(true);
    try {
      await createDelegation(userId, roomId, inviteRole);
      setShowInvite(false);
      setSearchQuery('');
      setSearchResults([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite');
    } finally {
      setInviteLoading(false);
    }
  };

  const handleRoleChange = async (id: number, role: DelegationRole) => {
    try {
      await updateDelegationRole(id, role);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role');
    }
  };

  const handleRevoke = async (id: number) => {
    try {
      await revokeDelegation(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke');
    }
  };

  return (
    <IonModal isOpen={isOpen} onDidDismiss={onClose} initialBreakpoint={1} breakpoints={[1]}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Members</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={onClose}>
              <IonIcon icon={close} />
            </IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        {error && <IonText color="danger"><p>{error}</p></IonText>}

        {!showInvite ? (
          <>
            {isOwner && (
              <IonItem lines="full">
                <IonToggle
                  checked={isPublic}
                  onIonChange={(e) => onVisibilityChange(e.detail.checked)}
                >
                  Public room
                </IonToggle>
              </IonItem>
            )}

            {isOwner && (
              <IonButton expand="block" style={{ marginTop: 16, marginBottom: 16 }} onClick={() => setShowInvite(true)}>
                + Add a member
              </IonButton>
            )}

            <IonList>
              {delegations.length === 0 && (
                <IonItem>
                  <IonLabel><p>No members yet. Invite someone!</p></IonLabel>
                </IonItem>
              )}
              {delegations.map((d) => (
                <IonItem key={d.id}>
                  <IonAvatar slot="start">
                    <IonIcon icon={personCircleOutline} style={{ fontSize: 36, color: '#888' }} />
                  </IonAvatar>
                  <IonLabel>
                    <h2>{d.delegate.name ?? d.delegate.email}</h2>
                    <p>{d.delegate.email}</p>
                  </IonLabel>
                  {isOwner && (d.status === 'PENDING' || d.status === 'ACCEPTED') ? (
                    <IonSelect
                      value={d.role}
                      style={{ maxWidth: 80 }}
                      onIonChange={(e) => void handleRoleChange(d.id, e.detail.value as DelegationRole)}
                    >
                      <IonSelectOption value="COHOST">Co-host</IonSelectOption>
                      <IonSelectOption value="GUEST">Guest</IonSelectOption>
                    </IonSelect>
                  ) : (
                    <IonText color="medium" style={{ fontSize: 13 }}>
                      {d.role === 'COHOST' ? 'Co-host' : 'Guest'}
                    </IonText>
                  )}

                  {isOwner && d.status !== 'REVOKED' && (
                    <IonButton fill="clear" color="danger" size="small" onClick={() => void handleRevoke(d.id)}>
                      Remove
                    </IonButton>
                  )}
                </IonItem>
              ))}
            </IonList>
          </>
        ) : (
          <>
            <IonButtons>
              <IonButton onClick={() => { setShowInvite(false); setSearchQuery(''); setSearchResults([]); }}>
                ← Back
              </IonButton>
            </IonButtons>

            <h3>Invite a user</h3>

            <IonSearchbar
              value={searchQuery}
              onIonInput={(e) => void handleSearch(e.detail.value ?? '')}
              placeholder="Search by name or email..."
              debounce={200}
            />

            <IonItem style={{ marginTop: 16 }}>
              <IonLabel>Role</IonLabel>
              <IonSelect value={inviteRole} onIonChange={(e) => setInviteRole(e.detail.value as DelegationRole)}>
                <IonSelectOption value="COHOST">Co-host — play, pause, skip, add tracks</IonSelectOption>
                <IonSelectOption value="GUEST">Guest — add tracks only</IonSelectOption>
              </IonSelect>
            </IonItem>

            <IonList style={{ marginTop: 8 }}>
              {searchResults.map((u) => (
                <IonItem key={u.id} button onClick={() => void handleInvite(u.id)} disabled={inviteLoading}>
                  <IonAvatar slot="start">
                    <IonIcon icon={personCircleOutline} style={{ fontSize: 36, color: '#888' }} />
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
          </>
        )}
      </IonContent>
    </IonModal>
  );
});

export default RoomMembersModal;
