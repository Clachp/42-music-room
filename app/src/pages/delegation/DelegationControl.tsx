import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonCard,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { pauseCircle, playCircle, playSkipForward } from 'ionicons/icons';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  type Delegation,
  getDelegation,
  openDelegationStream,
  sendPlayerAction,
} from '@services/Delegation.service';

interface PlayerState {
  is_playing?: boolean;
  item?: {
    name?: string;
    artists?: Array<{ name: string }>;
    album?: { name?: string; images?: Array<{ url: string }> };
  };
}

const DelegationControl: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const delegationId = Number(id);

  const [delegation, setDelegation] = useState<Delegation | null>(null);
  const [playerState, setPlayerState] = useState<PlayerState | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getDelegation(delegationId)
      .then((d) => {
        setDelegation(d);
        if (d.status !== 'ACCEPTED') setError('Delegation is not active');
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [delegationId]);

  useEffect(() => {
    if (!delegation || delegation.status !== 'ACCEPTED') return;

    const close = openDelegationStream(delegationId, (data) => {
      const event = data as { playerState?: PlayerState };
      if (event.playerState) setPlayerState(event.playerState);
    });

    return close;
  }, [delegation, delegationId]);

  const handleAction = useCallback(async (action: 'play' | 'pause' | 'next') => {
    setActionLoading(true);
    setError('');
    try {
      const { playerState: updated } = await sendPlayerAction(delegationId, action);
      setPlayerState(updated as PlayerState);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionLoading(false);
    }
  }, [delegationId]);

  if (loading) {
    return (
      <IonPage>
        <IonContent className="ion-padding ion-text-center">
          <IonSpinner name="crescent" style={{ marginTop: '40vh' }} />
        </IonContent>
      </IonPage>
    );
  }

  const albumArt = playerState?.item?.album?.images?.[0]?.url;
  const trackName = playerState?.item?.name ?? 'No track playing';
  const artistName = playerState?.item?.artists?.map((a) => a.name).join(', ') ?? 'Unknown artist';
  const isPlaying = playerState?.is_playing ?? false;

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref="/delegation" />
          </IonButtons>
          <IonTitle>Remote Control</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        {delegation && (
          <IonCard>
            <IonCardHeader>
              <IonCardSubtitle>
                Controlling {delegation.owner.name ?? delegation.owner.email}'s room "{delegation.room.name}"
              </IonCardSubtitle>
              <IonCardTitle>Active</IonCardTitle>
            </IonCardHeader>
          </IonCard>
        )}

        <div style={{ textAlign: 'center', marginTop: 24 }}>
          {albumArt && (
            <img
              src={albumArt}
              alt="album"
              style={{ width: 250, height: 250, borderRadius: 12, objectFit: 'cover', boxShadow: '0 4px 20px rgba(0,0,0,0.3)' }}
            />
          )}
          <h2 style={{ marginTop: 16, marginBottom: 4 }}>{trackName}</h2>
          <p style={{ color: '#888', marginTop: 0 }}>{artistName}</p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 16, marginTop: 24 }}>
          <IonButton fill="clear" size="large" onClick={() => void handleAction(isPlaying ? 'pause' : 'play')} disabled={actionLoading}>
            <IonIcon icon={isPlaying ? pauseCircle : playCircle} style={{ fontSize: 64 }} />
          </IonButton>

          <IonButton fill="clear" size="large" onClick={() => void handleAction('next')} disabled={actionLoading}>
            <IonIcon icon={playSkipForward} style={{ fontSize: 40 }} />
          </IonButton>
        </div>

        {error && (
          <IonText color="danger">
            <p style={{ textAlign: 'center', marginTop: 16 }}>{error}</p>
          </IonText>
        )}
      </IonContent>
    </IonPage>
  );
};

export default DelegationControl;
