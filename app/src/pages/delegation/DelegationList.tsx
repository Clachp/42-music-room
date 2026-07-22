import {
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonContent,
  IonFab,
  IonFabButton,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonPage,
  IonRefresher,
  IonRefresherContent,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { add, close, settingsOutline } from 'ionicons/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useHistory } from 'react-router-dom';
import {
  type Delegation,
  type DelegationRole,
  listDelegations,
  respondDelegation,
  revokeDelegation,
  updateDelegationRole,
} from '@services/Delegation.service';
import { useAuth } from '@context/AuthContext';

const statusColor: Record<string, string> = {
  PENDING: 'warning',
  ACCEPTED: 'success',
  REJECTED: 'danger',
  REVOKED: 'medium',
};

const roleDescription: Record<DelegationRole, string> = {
  COHOST: 'Play, pause, skip, add tracks',
  GUEST: 'Add tracks only',
};

const DelegationList: React.FC = () => {
  const { user } = useAuth();
  const [delegations, setDelegations] = useState<Delegation[]>([]);
  const [segment, setSegment] = useState<'all' | 'owner' | 'delegate'>('all');
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Delegation | null>(null);
  const modal = useRef<HTMLIonModalElement>(null);
  const history = useHistory();

  const load = useCallback(async () => {
    try {
      setError('');
      const { delegations: data } = await listDelegations(segment);
      setDelegations(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    }
  }, [segment]);

  useEffect(() => { void load(); }, [load]);

  const handleRespond = async (id: number, accept: boolean) => {
    try {
      await respondDelegation(id, accept);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  };

  const handleRoleChange = async (role: DelegationRole) => {
    if (!selected) return;
    try {
      await updateDelegationRole(selected.id, role);
      setSelected((prev) => prev ? { ...prev, role } : null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  };

  const handleRevoke = async () => {
    if (!selected) return;
    try {
      await revokeDelegation(selected.id);
      await modal.current?.dismiss();
      setSelected(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  };

  const openSettings = (e: React.MouseEvent, d: Delegation) => {
    e.stopPropagation();
    setSelected(d);
    void modal.current?.present();
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Delegations</IonTitle>
        </IonToolbar>
        <IonToolbar>
          <IonSegment value={segment} onIonChange={(e) => setSegment(e.detail.value as typeof segment)}>
            <IonSegmentButton value="all">All</IonSegmentButton>
            <IonSegmentButton value="owner">Given</IonSegmentButton>
            <IonSegmentButton value="delegate">Received</IonSegmentButton>
          </IonSegment>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <IonRefresher slot="fixed" onIonRefresh={(e) => load().then(() => e.detail.complete())}>
          <IonRefresherContent />
        </IonRefresher>

        {error && (
          <IonText color="danger">
            <p className="ion-padding">{error}</p>
          </IonText>
        )}

        <IonList>
          {delegations.map((d) => (
            <IonItem
              key={d.id}
              button
              onClick={() => d.status === 'ACCEPTED' && d.delegateId === user?.id ? history.push(`/delegation/${d.id}/control`) : undefined}
            >
              <IonLabel>
                <h2>{d.owner.name ?? d.owner.email} → {d.delegate.name ?? d.delegate.email}</h2>
                <p>Room: {d.room.name} · {d.role}</p>
              </IonLabel>
              <IonBadge color={statusColor[d.status]} slot="end">{d.status}</IonBadge>

              {d.status === 'PENDING' && d.delegateId === user?.id && (
                <div slot="end" style={{ display: 'flex', gap: 4 }}>
                  <IonButton size="small" color="success" onClick={(e) => { e.stopPropagation(); void handleRespond(d.id, true); }}>
                    Accept
                  </IonButton>
                  <IonButton size="small" color="danger" fill="outline" onClick={(e) => { e.stopPropagation(); void handleRespond(d.id, false); }}>
                    Reject
                  </IonButton>
                </div>
              )}

              {d.ownerId === user?.id && (d.status === 'PENDING' || d.status === 'ACCEPTED') && (
                <IonButton slot="end" fill="clear" onClick={(e) => openSettings(e, d)}>
                  <IonIcon icon={settingsOutline} />
                </IonButton>
              )}
            </IonItem>
          ))}

          {delegations.length === 0 && (
            <IonItem>
              <IonLabel className="ion-text-center"><p>No delegations yet</p></IonLabel>
            </IonItem>
          )}
        </IonList>

        <IonFab vertical="bottom" horizontal="end" slot="fixed">
          <IonFabButton routerLink="/delegation/new">
            <IonIcon icon={add} />
          </IonFabButton>
        </IonFab>
      </IonContent>

      {/* Manage delegation modal */}
      <IonModal ref={modal} initialBreakpoint={0.5} breakpoints={[0, 0.5, 0.75]}>
        <IonHeader>
          <IonToolbar>
            <IonTitle>Manage delegation</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={() => modal.current?.dismiss()}>
                <IonIcon icon={close} />
              </IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          {selected && (
            <>
              <IonCard>
                <IonCardContent>
                  <p><strong>Delegate:</strong> {selected.delegate.name ?? selected.delegate.email}</p>
                  <p><strong>Room:</strong> {selected.room.name}</p>
                  <p><strong>Status:</strong> {selected.status}</p>
                </IonCardContent>
              </IonCard>

              <IonItem lines="full" style={{ marginTop: 16 }}>
                <IonLabel>
                  <h3>Role</h3>
                  <p>{roleDescription[selected.role]}</p>
                </IonLabel>
                <IonSelect
                  value={selected.role}
                  onIonChange={(e) => void handleRoleChange(e.detail.value as DelegationRole)}
                >
                  <IonSelectOption value="COHOST">Co-host — play, pause, skip, add tracks</IonSelectOption>
                  <IonSelectOption value="GUEST">Guest — add tracks only</IonSelectOption>
                </IonSelect>
              </IonItem>

              {selected.status === 'ACCEPTED' && (
                <IonButton
                  expand="block"
                  color="danger"
                  style={{ marginTop: 24 }}
                  onClick={() => void handleRevoke()}
                >
                  Revoke delegation
                </IonButton>
              )}
            </>
          )}
        </IonContent>
      </IonModal>
    </IonPage>
  );
};

export default DelegationList;
