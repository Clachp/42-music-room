import {
  IonContent,
  IonButton,
  IonPage,
  IonInput,
  IonInputPasswordToggle,
  useIonToast,
} from '@ionic/react';
import { useForm, Controller } from 'react-hook-form';
import { useState } from 'react';
import { zodResolver } from "@hookform/resolvers/zod"
import "../login/Login.css"
import { resetPassword } from '@services/Authentication.service';
import authSchema, { type NewPasswordBody } from '@shared/validations/auth.schema';
import { useLocation, useHistory } from "react-router"

export default function ResetPassword() {
  const [authError, setAuthError] = useState<string | null>(null);
  const [presentToast] = useIonToast();
  const history = useHistory();
  const location = useLocation();

  const token = new URLSearchParams(location.search).get('token');

  const { control, handleSubmit, formState: { isValid } } = useForm<NewPasswordBody>({
    resolver: zodResolver(authSchema.newPassword),
    mode: "onChange"
  });

  const onSubmit = async (data: NewPasswordBody) => {
    setAuthError(null);

    if (!token) {
      setAuthError('Lien de réinitialisation invalide.');
      return;
    }

    try {
      const res = await resetPassword({ password: data.password, resetToken: token });

      if (res.error) {
        setAuthError(res.error);
        presentToast({
          message: res.error,
          duration: 3000,
          color: 'danger',
          position: 'top',
        });
        return;
      }

      presentToast({
        message: res.message || 'Mot de passe réinitialisé avec succès.',
        duration: 3000,
        color: 'success',
        position: 'top',
      });
      history.replace('/login');
    } catch {
      setAuthError('Une erreur est survenue, réessaie.');
    }
  };

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className="ion-padding auth-page">
          <div className="auth-card">

            <h1>Reset your password</h1>

            {!token && (
              <p className="auth-error">
                Ce lien de réinitialisation est invalide ou incomplet. Merci de refaire une demande.
              </p>
            )}

            <form
              className="auth-form"
              onSubmit={handleSubmit(onSubmit)}
            >
              <Controller
                control={control}
                name="password"
                render={({ field, fieldState }) => (
                  <div>
                    <p>new password</p>
                    <IonInput
                      type="password"
                      autocomplete="new-password"
                      fill="outline"
                      class="custom"
                      className={fieldState.isTouched ? (fieldState.invalid ? 'ion-invalid ion-touched' : 'ion-valid ion-touched') : ''}
                      labelPlacement="stacked"
                      enterkeyhint="next"
                      value={field.value}
                      errorText={fieldState.error?.message}
                      onIonInput={(e) => { field.onChange(e.detail.value); setAuthError(null); }}
                      onIonBlur={field.onBlur}
                    >
                      <IonInputPasswordToggle slot="end"></IonInputPasswordToggle>
                    </IonInput>
                  </div>
                )}
              />

              <Controller
                control={control}
                name="password_confirmation"
                render={({ field, fieldState }) => (
                  <div>
                    <p>confirm your password</p>
                    <IonInput
                      type="password"
                      autocomplete="new-password"
                      fill="outline"
                      class="custom"
                      className={fieldState.isTouched ? (fieldState.invalid ? 'ion-invalid ion-touched' : 'ion-valid ion-touched') : ''}
                      labelPlacement="stacked"
                      enterkeyhint="done"
                      value={field.value}
                      errorText={fieldState.error?.message}
                      onIonInput={(e) => { field.onChange(e.detail.value); setAuthError(null); }}
                      onIonBlur={field.onBlur}
                    >
                      <IonInputPasswordToggle slot="end"></IonInputPasswordToggle>
                    </IonInput>
                  </div>
                )}
              />

              {authError && (<p className="auth-error">{authError}</p>)}

              <IonButton type="submit" disabled={!isValid || !token}>Réinitialiser le mot de passe</IonButton>
            </form>

          </div>
        </div>
      </IonContent>
    </IonPage>
  );
}
