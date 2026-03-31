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
import { useEffect, useMemo, useState } from "react";
import { SpotifyOauthConfiguration, SpotifySession } from "../../dto";

const API_BASE_URL = "http://localhost:4000";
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
        const response = await fetch(`${API_BASE_URL}/oauth/spotify/config`);

        if (!response.ok) {
          throw new Error("Failed to load Spotify OAuth configuration.");
        }

        const config: SpotifyOauthConfiguration = await response.json();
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

  const scopesLabel = useMemo(() => {
    if (!configuration?.scopes.length) {
      return "";
    }

    return configuration.scopes.join(", ");
  }, [configuration]);

  const handleConnect = () => {
    const redirectTo = `${window.location.origin}/home?modal=user-settings`;
    const authorizationUrl = `${API_BASE_URL}/oauth/spotify/login?redirectTo=${encodeURIComponent(
      redirectTo
    )}`;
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
                ? "Connect your Spotify account so this app can start using Spotify-authorized features."
                : "Spotify OAuth is not configured yet on the backend."}
            </p>
            <p>
              Redirect URI: <strong>{configuration.redirectUri}</strong>
            </p>
            {!!scopesLabel && (
              <p>
                Requested scopes: <strong>{scopesLabel}</strong>
              </p>
            )}
            {session ? (
              <>
                <p>
                  Connected as <strong>{session.user}</strong>
                  {session.email ? ` (${session.email})` : ""}.
                </p>
                <IonButton color="medium" onClick={onDisconnect}>
                  Disconnect Spotify
                </IonButton>
              </>
            ) : (
              <IonButton disabled={!configuration.isConfigured} onClick={handleConnect}>
                Connect Spotify
              </IonButton>
            )}
          </>
        )}
      </IonCardContent>
    </IonCard>
  );
};

export default SpotifyOauthSettings;
