import { IonButton, IonIcon } from '@ionic/react';
import { pause, play, playSkipBack, playSkipForward } from 'ionicons/icons';
import './PlayerController.css';

type PlayerControllerAction = 'next' | 'pause' | 'play' | 'previous' | null;

type PlayerControllerProps = {
  activeAction?: PlayerControllerAction;
  disabled?: boolean;
  isPlaying: boolean;
  onNext: () => void;
  onPrevious: () => void;
  onTogglePlayback: () => void;
};

const PlayerController: React.FC<PlayerControllerProps> = ({
  activeAction = null,
  disabled = false,
  isPlaying,
  onNext,
  onPrevious,
  onTogglePlayback
}) => {
  const areControlsDisabled = disabled || activeAction !== null;

  return (
    <div className='player-controller' aria-label='Playback controls'>
      <IonButton
        className='player-controller-button player-controller-button-secondary'
        fill='solid'
        shape='round'
        aria-label='Play previous track'
        disabled={areControlsDisabled}
        onClick={onPrevious}
      >
        <IonIcon icon={playSkipBack} />
      </IonButton>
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
        disabled={areControlsDisabled}
        onClick={onNext}
      >
        <IonIcon icon={playSkipForward} />
      </IonButton>
    </div>
  );
};

export default PlayerController;
