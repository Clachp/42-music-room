import { IonAccordion, IonAccordionGroup, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonModal, IonTitle, IonToolbar } from "@ionic/react";
import SpotifyOauthSettings from '@components/oauth/SpotifyOauthSettings';
import { SpotifySession } from "@/shared/dto";
import { useAuth } from "@/context/AuthContext";
import authSchema, { RegisterBody } from "@shared/validations/auth.schema";
import { Controller, Resolver, useForm } from "react-hook-form";
import { useCallback, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { updateUser } from "@/services/User.service";
import './SettingModal.css';

type SettingsProps = {
  isModalOpen: boolean;
  closeModal: () => void;
  spotifyAuthError: string;
  handleDisconnectSpotify: () => void;
  spotifySession: SpotifySession | null
}

const SettingsModal: React.FC<SettingsProps> = ({
  isModalOpen, closeModal, spotifyAuthError, handleDisconnectSpotify, spotifySession
}) => {
  const { user, setUser } = useAuth();
  const [authError, setAuthError] = useState<string | null>(null);
  const [isEdit, setIsEdit] = useState<boolean>(false);

  const resolver: Resolver<RegisterBody> = useCallback(
    async (values, context, options) => {
      return (zodResolver(authSchema.register) as Resolver<RegisterBody>)(values, context, options);
    }, []
  );

  const { control, handleSubmit, watch, formState: { errors, isDirty }, reset } = useForm<RegisterBody>({
    resolver,
    mode: "onTouched",
    defaultValues: {
      username: user?.name ?? '',
      email: user?.email ?? '',
    }
  });
  const password = watch('password');

  const onSubmit = async (data: RegisterBody) => {
    setAuthError(null);
    try {
      const res = user && await updateUser(data as RegisterBody, user.id);

      if (res.error) {
        setAuthError(res.error);
        return;
      }

      setUser(res);
      // history.replace(location.state?.from ?? '/home');
    } catch {
      setAuthError('Une erreur est survenue, réessaie.');
    }
  };


  return (
    <IonModal isOpen={isModalOpen} onDidDismiss={closeModal}>
      <IonHeader>
        <IonToolbar>
          <IonTitle>User Settings</IonTitle>
          <IonButtons slot="end">
            <IonButton onClick={closeModal}>Close</IonButton>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <IonAccordionGroup>
          <IonAccordion value="profil">
            <IonItem slot="header" color="light">
              <IonLabel>My Profil</IonLabel>
            </IonItem>

            {isEdit ? <div slot="content">
              <form className="auth-form" onSubmit={handleSubmit(onSubmit)}>
                <Controller
                  control={control}
                  name="username"
                  render={({ field }) => (
                    <div>
                      <p>username</p>
                      <IonInput
                        fill="outline"
                        clearInput
                        class="custom"
                        className={errors.username ? 'ion-invalid ion-touched' : 'ion-valid'}
                        placeholder="username"
                        value={field.value}
                        errorText={errors.username?.message}
                        onIonInput={(e) => field.onChange(e.detail.value)}
                        onIonBlur={field.onBlur}
                      />
                    </div>
                  )}
                />
                <Controller
                  control={control}
                  name="email"
                  render={({ field }) => (
                    <div>
                      <p>email address</p>
                      <IonInput
                        type="email"
                        fill="outline"
                        clearInput
                        class="custom"
                        className={errors.email ? 'ion-invalid ion-touched' : 'ion-valid'}
                        placeholder="name@domain.com"
                        value={field.value}
                        errorText={errors.email?.message}
                        onIonInput={(e) => field.onChange(e.detail.value)}
                        onIonBlur={field.onBlur}
                      />
                    </div>
                  )}
                />
                <Controller
                  control={control}
                  name="password"
                  render={({ field }) => (
                    <div>
                      <p>new password <span style={{ opacity: 0.5, fontWeight: 400 }}>(optional)</span></p>
                      <IonInput
                        type="password"
                        fill="outline"
                        clearInput
                        class="custom"
                        placeholder="leave blank to keep current"
                        value={field.value}
                        errorText={errors.password?.message}
                        onIonInput={(e) => field.onChange(e.detail.value)}
                        onIonBlur={field.onBlur}
                      />
                    </div>
                  )}
                />
                {password && (
                  <Controller
                    control={control}
                    name="password_confirmation"
                    rules={{ validate: v => v === password || 'Passwords do not match' }}
                    render={({ field }) => (
                      <div>
                        <p>confirm new password</p>
                        <IonInput
                          type="password"
                          fill="outline"
                          clearInput
                          class="custom"
                          className={errors.password_confirmation ? 'ion-invalid ion-touched' : ''}
                          placeholder="xxxxxxxxxxx"
                          value={field.value}
                          errorText={errors.password_confirmation?.message}
                          onIonInput={(e) => field.onChange(e.detail.value)}
                          onIonBlur={field.onBlur}
                        />
                      </div>
                    )}
                  />
                )}
                <div className="button-group">
                  <IonButton fill="outline" onClick={() => setIsEdit(false)}>Cancel</IonButton>
                  <IonButton type="submit" disabled={!isDirty}>Save changes</IonButton>
                </div>
              </form>
              {authError && (<p style={{ color: 'red' }}>{authError}</p>)}
            </div> :
              <div slot="content">
                <div>
                  <p><strong>Username</strong></p>
                  <p>{user?.name ?? '—'}</p>
                </div>
                <div>
                  <p><strong>Email</strong></p>
                  <p>{user?.email ?? '—'}</p>
                </div>
                <IonButton onClick={() => {
                  reset({ username: user?.name ?? '', email: user?.email ?? '' });
                  setIsEdit(true);
                }}>
                  Edit profile
                </IonButton>
              </div>

            }


          </IonAccordion>
          <IonAccordion value="spotify">
            <IonItem slot="header" color="light">
              <IonLabel>Spotify settings</IonLabel>
            </IonItem>
            <div slot="content" className="user-settings-container">
              <SpotifyOauthSettings
                authError={spotifyAuthError}
                onDisconnect={handleDisconnectSpotify}
                session={spotifySession}
              />
            </div>
          </IonAccordion>
        </IonAccordionGroup>
      </IonContent>
    </IonModal>)
}

export default SettingsModal;