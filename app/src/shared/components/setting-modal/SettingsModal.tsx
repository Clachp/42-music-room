import {
  IonAccordion,
  IonAccordionGroup,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonInput,
  IonInputPasswordToggle,
  IonItem,
  IonLabel,
  IonModal,
  IonTitle,
  IonToolbar,
  useIonAlert,
  useIonToast,
} from "@ionic/react";
import SpotifyOauthSettings from "@components/oauth/SpotifyOauthSettings";
import { SpotifySession } from "@/shared/dto";
import { useAuth } from "@/context/AuthContext";
import authSchema, { UpdateBody } from "@shared/validations/auth.schema";
import { Controller, Resolver, useForm } from "react-hook-form";
import { useCallback, useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { updateUser, deleteUser } from "@/services/User.service";
import { getErrorMessage } from "@/services/apiFetch";
import { useHistory } from "react-router-dom";
import "./Settings.css";
import ProfileSettings from "./ProfileSettings";

type SettingsProps = {
  isModalOpen: boolean;
  closeModal: () => void;
  spotifyAuthError: string;
  handleDisconnectSpotify: () => void;
  spotifySession: SpotifySession | null;
};

const SettingsModal: React.FC<SettingsProps> = ({
  isModalOpen,
  closeModal,
  spotifyAuthError,
  handleDisconnectSpotify,
  spotifySession,
}) => {
  const { user, setUser } = useAuth();
  const history = useHistory();
  const [formError, setFormError] = useState<string | null>(null);
  const [isEdit, setIsEdit] = useState<boolean>(false);
  const [presentToast] = useIonToast();
  const [presentAlert] = useIonAlert();
  const [isProfileDirty, setIsProfileDirty] = useState(false);
  const discardConfirmedRef = useRef(false);

  const [openDeleteModal, setOpenDeleteModal] = useState<boolean>(false);

  useEffect(() => {
    if (isModalOpen) discardConfirmedRef.current = false;
  }, [isModalOpen]);

  const resolver: Resolver<UpdateBody> = useCallback(
    async (values, context, options) => {
      return (zodResolver(authSchema.update) as Resolver<UpdateBody>)(
        values,
        context,
        options,
      );
    },
    [],
  );

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors, isDirty },
    reset,
  } = useForm<UpdateBody>({
    resolver,
    mode: "onTouched",
    defaultValues: {
      username: user?.name ?? "",
      email: user?.email ?? "",
    },
  });
  const password = watch("password");

  const confirmDiscardIfNeeded = useCallback(async () => {
    if (discardConfirmedRef.current) return true;
    if (!isProfileDirty && !(isEdit && isDirty)) return true;

    return new Promise<boolean>((resolve) => {
      presentAlert({
        header: "Unsaved changes",
        message: "You have unsaved changes. Discard them?",
        buttons: [
          {
            text: "Keep editing",
            role: "cancel",
            handler: () => resolve(false),
          },
          {
            text: "Discard changes",
            role: "destructive",
            handler: () => {
              discardConfirmedRef.current = true;
              if (isEdit && isDirty) {
                reset();
                setIsEdit(false);
                setFormError(null);
              }
              resolve(true);
            },
          },
        ],
      });
    });
  }, [isProfileDirty, isEdit, isDirty, presentAlert, reset]);

  const handleCloseClick = async () => {
    if (await confirmDiscardIfNeeded()) closeModal();
  };

  const onSubmit = async (data: UpdateBody) => {
    setFormError(null);
    if (!user) return;

    try {
      const updated = await updateUser(data, user.id);
      setUser(updated);
      presentToast({
        message: "Profile updated successfully",
        duration: 1800,
        color: "success",
        position: "bottom",
      });
      setIsEdit(false);
    } catch (err) {
      const message = getErrorMessage(err, "update error");
      setFormError(message);
      presentToast({
        message,
        duration: 1800,
        color: "danger",
        position: "bottom",
      });
    }
  };

  const goToProfilePage = () => {
    if (!user) return;
    closeModal();
    history.push(`/profile/${user.id}`);
  };

  const onDelete = async () => {
    try {
      if (user) await deleteUser(user.id);
      closeModal();
      setUser(null);
    } catch {
      presentToast({
        message: "Error deleting account",
        duration: 1800,
        color: "danger",
        position: "bottom",
      });
    }
  };

  return (
    <>
      <IonModal
        isOpen={isModalOpen}
        canDismiss={confirmDiscardIfNeeded}
        onDidDismiss={closeModal}
      >
        <IonHeader>
          <IonToolbar>
            <IonTitle>Settings</IonTitle>
            <IonButtons slot="end">
              <IonButton onClick={() => void handleCloseClick()}>
                Close
              </IonButton>
            </IonButtons>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <IonAccordionGroup className="ion-margin">
            <IonAccordion value="profile" className="margin-elements">
              <IonItem slot="header">
                <IonLabel>My Profile</IonLabel>
              </IonItem>
              <div slot="content">
                <ProfileSettings
                  goToProfilePage={goToProfilePage}
                  isModalOpen={isModalOpen}
                  onDirtyChange={setIsProfileDirty}
                />
              </div>
            </IonAccordion>
            <IonAccordion value="account" className="margin-elements">
              <IonItem slot="header">
                <IonLabel>My Account</IonLabel>
              </IonItem>

              {isEdit ? (
                <div slot="content" className="settings-content">
                  <form
                    className="settings-form"
                    onSubmit={handleSubmit(onSubmit)}
                  >
                    <Controller
                      control={control}
                      name="username"
                      render={({ field }) => (
                        <IonItem className="space-between">
                          <IonLabel color="medium">username</IonLabel>
                          <IonInput
                            class="custom"
                            className={
                              errors.username
                                ? "ion-invalid ion-touched"
                                : "ion-valid"
                            }
                            placeholder="username"
                            value={field.value}
                            errorText={errors.username?.message}
                            onIonInput={(e) => {
                              field.onChange(e.detail.value);
                              setFormError(null);
                            }}
                            onIonBlur={field.onBlur}
                          />
                        </IonItem>
                      )}
                    />
                    <Controller
                      control={control}
                      name="email"
                      render={({ field }) => (
                        <IonItem className="space-between">
                          <IonLabel color="medium">email address</IonLabel>
                          <IonInput
                            type="email"
                            class="custom"
                            className={
                              errors.email
                                ? "ion-invalid ion-touched"
                                : "ion-valid"
                            }
                            value={field.value}
                            errorText={errors.email?.message}
                            onIonInput={(e) => {
                              field.onChange(e.detail.value);
                              setFormError(null);
                            }}
                            onIonBlur={field.onBlur}
                          />
                        </IonItem>
                      )}
                    />
                    <Controller
                      control={control}
                      name="password"
                      render={({ field }) => (
                        <IonItem className="space-between">
                          <IonLabel color="medium">
                            new password
                            <span style={{ opacity: 0.5, fontWeight: 400 }}>
                              {" "}
                              (optional)
                            </span>
                          </IonLabel>
                          <IonInput
                            type="password"
                            class="custom"
                            className={
                              errors.password ? "ion-invalid ion-touched" : ""
                            }
                            value={field.value}
                            errorText={errors.password?.message}
                            onIonInput={(e) => {
                              field.onChange(e.detail.value);
                              setFormError(null);
                            }}
                            onIonBlur={field.onBlur}
                          >
                            <IonInputPasswordToggle slot="end"></IonInputPasswordToggle>
                          </IonInput>
                        </IonItem>
                      )}
                    />
                    {password && (
                      <Controller
                        control={control}
                        name="password_confirmation"
                        render={({ field }) => (
                          <IonItem>
                            <IonLabel color="medium">
                              confirm new password
                            </IonLabel>
                            <IonInput
                              type="password"
                              class="custom"
                              className={
                                errors.password_confirmation
                                  ? "ion-invalid ion-touched"
                                  : ""
                              }
                              value={field.value}
                              errorText={errors.password_confirmation?.message}
                              onIonInput={(e) => {
                                field.onChange(e.detail.value);
                                setFormError(null);
                              }}
                              onIonBlur={field.onBlur}
                            >
                              <IonInputPasswordToggle slot="end"></IonInputPasswordToggle>
                            </IonInput>
                          </IonItem>
                        )}
                      />
                    )}
                    <div className="button-group">
                      <IonButton
                        fill="outline"
                        onClick={() => {
                          setIsEdit(false);
                          reset();
                          setFormError(null);
                        }}
                      >
                        Cancel
                      </IonButton>
                      <IonButton type="submit" disabled={!isDirty}>
                        Save changes
                      </IonButton>
                      <IonButton
                        color="danger"
                        onClick={() => setOpenDeleteModal(true)}
                      >
                        Delete my account
                      </IonButton>
                    </div>
                  </form>
                  {formError && <p style={{ color: "red" }}>{formError}</p>}
                </div>
              ) : (
                <div slot="content" className="settings-content">
                  <IonItem className="space-between">
                    <IonLabel color="medium">username</IonLabel>
                    <p>{user?.name ?? "—"}</p>
                  </IonItem>
                  <IonItem className="space-between">
                    <IonLabel color="medium">email</IonLabel>
                    <p>{user?.email ?? "—"}</p>
                  </IonItem>
                  <div className="button-group">
                    <IonButton
                      onClick={() => {
                        reset({
                          username: user?.name ?? "",
                          email: user?.email ?? "",
                        });
                        setIsEdit(true);
                      }}
                    >
                      Edit profile
                    </IonButton>
                  </div>
                </div>
              )}
            </IonAccordion>
            <IonAccordion value="spotify" className="margin-elements">
              <IonItem slot="header">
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

      <IonModal
        isOpen={openDeleteModal}
        onDidDismiss={() => setOpenDeleteModal(false)}
      >
        <IonHeader>
          <IonToolbar>
            <IonTitle>Delete account</IonTitle>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <p>
            Are you sure you want to delete your account? This action is{" "}
            <strong>irreversible</strong>.
          </p>
          <div className="button-group">
            <IonButton fill="outline" onClick={() => setOpenDeleteModal(false)}>
              Cancel
            </IonButton>
            <IonButton color="danger" onClick={onDelete}>
              Confirm deletion
            </IonButton>
          </div>
        </IonContent>
      </IonModal>
    </>
  );
};

export default SettingsModal;
