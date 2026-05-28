import { IonButton, IonIcon, IonRange } from '@ionic/react';
import { pause, play, playSkipForward, volumeLow, volumeHigh } from 'ionicons/icons';
import { useRef } from 'react';
import './PlayerController.css';

type PlayerControllerAction = 'next' | 'pause' | 'play' | null;

type PlayerControllerProps = {
  activeAction?: PlayerControllerAction;
  disabled?: boolean;
  isPlaying: boolean;
  isNextDisabled?: boolean;
  onNext: () => void;
  onTogglePlayback: () => void;
  progressMs?: number;
  durationMs?: number;
  volumePercent?: number;
  canControlVolume?: boolean;
  onVolumeChange?: (volume: number) => void;
};

const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const PlayerController: React.FC<PlayerControllerProps> = ({
  activeAction = null,
  disabled = false,
  isPlaying,
  isNextDisabled = false,
  onNext,
  onTogglePlayback,
  progressMs,
  durationMs,
  volumePercent,
  canControlVolume = false,
  onVolumeChange
}) => {
  const volumeDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const areControlsDisabled = disabled || activeAction !== null;
  const hasProgress = typeof progressMs === 'number' && typeof durationMs === 'number' && durationMs > 0;
  const hasVolume = typeof volumePercent === 'number';
  const progressPct = hasProgress ? Math.min(100, (progressMs! / durationMs!) * 100) : 0;

  return (
    <div className='player-controller' aria-label='Playback controls'>

      {/* Row 1 — buttons centered */}
      <div className='player-buttons'>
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

      {/* Row 2 — progress centered + volume on the right */}
      {(hasProgress || hasVolume) && (
        <div className='player-bottom-row'>
          {hasProgress && (
            <div className='player-progress-row'>
              <span className='player-time'>{fmt(progressMs!)}</span>
              <div className='player-progress-track'>
                <div className='player-progress-fill' style={{ width: `${progressPct}%` }} />
              </div>
              <span className='player-time'>{fmt(durationMs!)}</span>
            </div>
          )}
          {hasVolume && (
            <div className='player-volume-row'>
              <IonIcon icon={volumeLow} className='player-volume-icon' />
              <IonRange
                className='player-volume-range'
                min={0}
                max={100}
                value={volumePercent}
                disabled={!canControlVolume}
                onIonChange={(e) => {
                const val = e.detail.value as number;
                if (volumeDebounce.current) clearTimeout(volumeDebounce.current);
                volumeDebounce.current = setTimeout(() => onVolumeChange?.(val), 300);
              }}
              />
              <IonIcon icon={volumeHigh} className='player-volume-icon' />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PlayerController;
