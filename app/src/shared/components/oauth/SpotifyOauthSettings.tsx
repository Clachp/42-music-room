import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonSpinner,
  IonText
} from "@ionic/react";
import "./SpotifyOauthSettings.css";
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { SpotifyOauthConfiguration, SpotifySession } from "@dto";
import { buildSpotifyOauthLoginUrl, getSpotifyOauthConfiguration } from "@services/Oauth.service";

type SpotifyOauthSettingsProps = {
  authError: string;
  onDisconnect: () => void;
  session: SpotifySession | null;
};

const SpotifyOauthSettings: React.FC<SpotifyOauthSettingsProps> = ({
  authError,
  onDisconnect,
  session
}) => {
  const [configuration, setConfiguration] = useState<SpotifyOauthConfiguration | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [configError, setConfigError] = useState("");

  useEffect(() => {
    const fetchConfiguration = async () => {
      setIsLoading(true);
      setConfigError("");

      try {
        const config: SpotifyOauthConfiguration = await getSpotifyOauthConfiguration();
        setConfiguration(config);
      } catch (configError) {
        console.error(configError);
        setConfigError("Unable to load Spotify settings right now.");
      } finally {
        setIsLoading(false);
      }
    };

    void fetchConfiguration();
  }, []);

  const handleConnect = () => {
    const redirectTo = Capacitor.isNativePlatform()
      ? "musicroom://oauth-callback"
      : `${window.location.origin}/home?modal=user-settings`;
    const authorizationUrl = buildSpotifyOauthLoginUrl(redirectTo);
    window.location.assign(authorizationUrl);
  };

  return (
    <IonCard>
      <IonCardHeader>
        <IonCardSubtitle>Spotify</IonCardSubtitle>
        <IonCardTitle>OAuth Connection</IonCardTitle>
      </IonCardHeader>
      <IonCardContent>
        {isLoading && <IonSpinner name="crescent" />}
        {!isLoading && !!authError && (
          <IonText color="danger">
            <p>{authError}</p>
          </IonText>
        )}
        {!isLoading && !!configError && (
          <IonText color="danger">
            <p>{configError}</p>
          </IonText>
        )}
        {!isLoading && !configError && configuration && (
          <>
            <p>
              {configuration.isConfigured
                ? "Connect your Spotify account so this app can start using Spotify's api features."
                : "Spotify OAuth is not configured yet on the backend."}
            </p>
            {session ? (
              <div className='connection-button-container'>
                <p>
                  Connected as <strong>{session.user}</strong>
                  {session.email ? ` (${session.email})` : ""}.
                </p>
                <IonButton color="medium" onClick={onDisconnect}>
                  Disconnect Spotify
                </IonButton>
              </div>
            ) : (
              <div className="connection-button-container">
                <IonButton disabled={!configuration.isConfigured} onClick={handleConnect}>
                  Connect Spotify
                </IonButton>
              </div>
            )}
          </>
        )}
      </IonCardContent>
    </IonCard>
  );
};

export default SpotifyOauthSettings;
