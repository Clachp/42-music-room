import { IonAccordion, IonAccordionGroup, IonButton, IonButtons, IonCard, IonContent, IonHeader, IonIcon, IonInput, IonInputPasswordToggle, IonItem, IonLabel, IonModal, IonNote, IonTitle, IonToolbar, useIonToast } from "@ionic/react";
import SpotifyOauthSettings from '@components/oauth/SpotifyOauthSettings';
import { SpotifySession } from "@/shared/dto";
import { useAuth } from "@/context/AuthContext";
import authSchema, { UpdateBody } from "@shared/validations/auth.schema";
import { Controller, Resolver, useForm } from "react-hook-form";
import { useCallback, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { updateUser, deleteUser } from "@/services/User.service";
import { useHistory } from 'react-router-dom';
import './SettingModal.css';
import ProfileSettings from "./ProfileSettings";
import { personCircleOutline } from "ionicons/icons";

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
  const history = useHistory();
  const [formError, setFormError] = useState<string | null>(null);
  const [isEdit, setIsEdit] = useState<boolean>(false);
  const [presentToast] = useIonToast();

  const [openDeleteModal, setOpenDeleteModal] = useState<boolean>(false);


  const resolver: Resolver<UpdateBody> = useCallback(
    async (values, context, options) => {
      return (zodResolver(authSchema.update) as Resolver<UpdateBody>)(values, context, options);
    }, []
  );

  const { control, handleSubmit, watch, formState: { errors, isDirty }, reset } = useForm<UpdateBody>({
    resolver,
    mode: "onTouched",
    defaultValues: {
      username: user?.name ?? '',
      email: user?.email ?? '',
    }
  });
  const password = watch('password');

  const onSubmit = async (data: UpdateBody) => {
    setFormError(null);
    try {
      const res = user && await updateUser(data as UpdateBody, user.id);

      if (res.error) {
        setFormError(res.error);
        presentToast({
          message: formError || 'update error',
          duration: 1800,
          color: 'danger',
          position: 'bottom',
        });
        return;
      }

      setUser(res);
      presentToast({
        message: 'Profile updated successfully',
        duration: 1800,
        color: 'success',
        position: 'bottom',
      });
      setIsEdit(false);

    } catch {
      presentToast({
        message: formError || 'update error',
        duration: 1800,
        color: 'danger',
        position: 'bottom',
      });
    }
  };

  const goToProfilePage = (edit: boolean) => {
    if (!user) return;
    closeModal();
    history.push(`/profile/${user.id}${edit ? '?edit=true' : ''}`);
  };

  const onDelete = async () => {
    try {
      if (user) await deleteUser(user.id);
      closeModal();
      setUser(null);
    } catch {
      presentToast({
        message: 'Error deleting account',
        duration: 1800,
        color: 'danger',
        position: 'bottom',
      });
    }
  };

  return (
    <>
      <IonModal isOpen={isModalOpen} onDidDismiss={closeModal}>
        <IonHeader>
          <IonToolbar>
            <IonTitle>Settings</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={closeModal}>Close</IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent className='ion-padding'>
          <IonAccordionGroup className='ion-margin'>
            <IonAccordion value="profile">
              <IonItem slot="header" color="light">
                <IonLabel>My Profile</IonLabel>
              </IonItem>
              <div slot="content">
                <p><strong>Manage the visibility of your profile informations</strong></p>
                <IonButton 
                  shape="round"
                  color="primary"
                  fill="clear"
                  title="View my Profile page"
                  onClick={() => goToProfilePage(false)}
                >
                  <IonIcon size='large' icon={personCircleOutline} slot="icon-only"></IonIcon>
                </IonButton>
                  <IonNote>View my Profile page</IonNote>
                <ProfileSettings />
              </div>
            </IonAccordion>
            <IonAccordion value="account">
              <IonItem slot="header" color="light">
                <IonLabel>My Account</IonLabel>
              </IonItem>

              {isEdit ? <div slot="content" className="profile-content">
                <form className="setting-form" onSubmit={handleSubmit(onSubmit)}>
                  <Controller
                    control={control}
                    name="username"
                    render={({ field }) => (
                      <div>
                        <p><strong>username</strong></p>
                        <IonInput
                          class="custom"
                          className={errors.username ? 'ion-invalid ion-touched' : 'ion-valid'}
                          placeholder="username"
                          value={field.value}
                          errorText={errors.username?.message}
                          onIonInput={(e) => { field.onChange(e.detail.value); setFormError(null); }}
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
                        <p><strong>email address</strong></p>
                        <IonInput
                          type="email"
                          class="custom"
                          className={errors.email ? 'ion-invalid ion-touched' : 'ion-valid'}
                          value={field.value}
                          errorText={errors.email?.message}
                          onIonInput={(e) => { field.onChange(e.detail.value); setFormError(null); }}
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
                        <p><strong>new password </strong><span style={{ opacity: 0.5, fontWeight: 400 }}>(optional)</span></p>
                        <IonInput
                          type="password"
                          class="custom"
                          className={errors.password ? 'ion-invalid ion-touched' : ''}
                          value={field.value}
                          errorText={errors.password?.message}
                          onIonInput={(e) => { field.onChange(e.detail.value); setFormError(null); }}
                          onIonBlur={field.onBlur}
                        >
                          <IonInputPasswordToggle slot="end"></IonInputPasswordToggle>
                        </IonInput>
                      </div>
                    )}
                  />
                  {password && (
                    <Controller
                      control={control}
                      name="password_confirmation"
                      render={({ field }) => (
                        <div>
                          <p><strong>confirm new password</strong></p>
                          <IonInput
                            type="password"
                            class="custom"
                            className={errors.password_confirmation ? 'ion-invalid ion-touched' : ''}
                            value={field.value}
                            errorText={errors.password_confirmation?.message}
                            onIonInput={(e) => { field.onChange(e.detail.value); setFormError(null); }}
                            onIonBlur={field.onBlur}
                          >
                            <IonInputPasswordToggle slot="end"></IonInputPasswordToggle>
                          </IonInput>
                        </div>
                      )}
                    />
                  )}
                  <div className="button-group">
                    <IonButton fill="outline" onClick={() => {
                      setIsEdit(false);
                      reset();
                      setFormError(null)
                    }}>Cancel</IonButton>
                    <IonButton type="submit" disabled={!isDirty}>Save changes</IonButton>
                    <IonButton color="danger" onClick={() => setOpenDeleteModal(true)}>Delete my account</IonButton>

                  </div>
                </form>
                {formError && (<p style={{ color: 'red' }}>{formError}</p>)}
              </div> :
                <div slot="content" className="profile-content">
                  <div>
                    <p><strong>username</strong></p>
                    <p>{user?.name ?? '—'}</p>
                  </div>
                  <div>
                    <p><strong>email</strong></p>
                    <p>{user?.email ?? '—'}</p>
                  </div>
                  <div className="button-group">

                    <IonButton onClick={() => {
                      reset({ username: user?.name ?? '', email: user?.email ?? '' });
                      setIsEdit(true);
                    }}>
                      Edit profile
                    </IonButton>
                  </div>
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
      </IonModal>

      <IonModal isOpen={openDeleteModal} onDidDismiss={() => setOpenDeleteModal(false)}>
        <IonHeader>
          <IonToolbar>
            <IonTitle>Delete account</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <p>Are you sure you want to delete your account? This action is <strong>irreversible</strong>.</p>
          <div className="button-group">
            <IonButton fill="outline" onClick={() => setOpenDeleteModal(false)}>Cancel</IonButton>
            <IonButton color="danger" onClick={onDelete}>Confirm deletion</IonButton>
          </div>
        </IonContent>
      </IonModal>
    </>
  )
}

export default SettingsModal;