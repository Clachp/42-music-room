import { IonButton, IonIcon } from '@ionic/react';
import { pause, play, playSkipForward } from 'ionicons/icons';
import './PlayerController.css';

type PlayerControllerAction = 'next' | 'pause' | 'play' | null;

type PlayerControllerProps = {
  activeAction?: PlayerControllerAction;
  disabled?: boolean;
  isPlaying: boolean;
  isNextDisabled?: boolean;
  onNext: () => void;
  onTogglePlayback: () => void;
};

const PlayerController: React.FC<PlayerControllerProps> = ({
  activeAction = null,
  disabled = false,
  isPlaying,
  isNextDisabled = false,
  onNext,
  onTogglePlayback
}) => {
  const areControlsDisabled = disabled || activeAction !== null;

  return (
    <div className='player-controller' aria-label='Playback controls'>
      <IonButton
        className='player-controller-button player-controller-button-primary'
        fill='solid'
        shape='round'
        aria-label={isPlaying ? 'Pause playback' : 'Resume playback'}
        disabled={areControlsDisabled}
        onClick={onTogglePlayback}
      >
        <IonIcon icon={isPlaying ? pause : play} />
      </IonButton>
      <IonButton
        className='player-controller-button player-controller-button-secondary'
        fill='solid'
        shape='round'
        aria-label='Play next track'
        disabled={areControlsDisabled || isNextDisabled}
        onClick={onNext}
      >
        <IonIcon icon={playSkipForward} />
      </IonButton>
    </div>
  );
};

export default PlayerController;
