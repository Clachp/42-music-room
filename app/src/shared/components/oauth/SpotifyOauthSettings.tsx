import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonSpinner,
  IonText,
} from "@ionic/react";
import "./SpotifyOauthSettings.css";
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { SpotifyOauthConfiguration, SpotifySession } from "@dto";
import {
  buildSpotifyOauthLoginUrl,
  getSpotifyOauthConfiguration,
} from "@services/Oauth.service";
import {
  getSpotifyUserDevices,
  SpotifyDevice,
} from "@services/Spotify.service";
import { readStoredAuthSession } from "@/shared/authSessionStorage";

type SpotifyOauthSettingsProps = {
  authError: string;
  onDisconnect: () => void;
  session: SpotifySession | null;
};

const SpotifyOauthSettings: React.FC<SpotifyOauthSettingsProps> = ({
  authError,
  onDisconnect,
  session,
}) => {
  const [configuration, setConfiguration] =
    useState<SpotifyOauthConfiguration | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [configError, setConfigError] = useState("");
  const [devices, setDevices] = useState<SpotifyDevice[]>([]);
  const [devicesError, setDevicesError] = useState("");
  const [isLoadingDevices, setIsLoadingDevices] = useState(false);

  useEffect(() => {
    const fetchConfiguration = async () => {
      setIsLoading(true);
      setConfigError("");

      try {
        const config: SpotifyOauthConfiguration =
          await getSpotifyOauthConfiguration();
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

  useEffect(() => {
    if (!session) {
      setDevices([]);
      setDevicesError("");
      return;
    }

    const fetchDevices = async () => {
      setIsLoadingDevices(true);
      setDevicesError("");

      try {
        const { devices } = await getSpotifyUserDevices();
        setDevices(devices);
      } catch (devicesError) {
        console.error(devicesError);
        setDevicesError("Unable to load your Spotify devices right now.");
      } finally {
        setIsLoadingDevices(false);
      }
    };

    void fetchDevices();
  }, [session]);

  const handleConnect = () => {
    const isNative = Capacitor.isNativePlatform();
    const redirectTo = isNative
      ? "musicroom://oauth-callback"
      : `${window.location.origin}${import.meta.env.BASE_URL}home?modal=user-settings`;
    const appAccessToken = isNative
      ? readStoredAuthSession()?.accessToken
      : undefined;
    const authorizationUrl = buildSpotifyOauthLoginUrl(
      redirectTo,
      appAccessToken,
    );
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
              <div className="connection-button-container">
                <p>
                  Connected as <strong>{session.user}</strong>
                  {session.email ? ` (${session.email})` : ""}.
                </p>
                <div className="spotify-devices">
                  {isLoadingDevices && <IonSpinner name="crescent" />}
                  {!isLoadingDevices && !!devicesError && (
                    <IonText color="danger">
                      <p className="spotify-devices-text">{devicesError}</p>
                    </IonText>
                  )}
                  {!isLoadingDevices && !devicesError && (
                    <IonText color="medium">
                      <p className="spotify-devices-text">
                        {devices.length === 0
                          ? "No available Spotify player devices. Open Spotify on a device to see it here."
                          : `Available devices: ${devices
                              .map((device) => device.name)
                              .filter(Boolean)
                              .join(", ")}`}
                      </p>
                    </IonText>
                  )}
                </div>
                <IonButton color="medium" onClick={onDisconnect}>
                  Disconnect Spotify
                </IonButton>
              </div>
            ) : (
              <div className="connection-button-container">
                <IonButton
                  disabled={!configuration.isConfigured}
                  onClick={handleConnect}
                >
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
