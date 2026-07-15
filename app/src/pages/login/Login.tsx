import {
  IonContent,
  IonButton,
  IonPage,
  IonInput,
  IonInputPasswordToggle,
  useIonToast,
} from '@ionic/react';
import { useForm, Controller } from 'react-hook-form';
import type { Resolver } from 'react-hook-form';
import { useState, useRef, useCallback } from 'react';
import { zodResolver } from "@hookform/resolvers/zod"
import "./Login.css"
import { activateUser, buildGoogleOauthUrl, loginUser, signupUser, sendPasswordResetEmail } from '@services/Authentication.service';
import type { AuthUser } from '@dto';
import authSchema, { type LoginBody, type RegisterBody } from '@shared/validations/auth.schema';
import { useLocation, useHistory } from "react-router-dom"

type FieldName = 'email' | 'password' | 'password_confirmation' | 'username';
const LOGIN_STEPS: FieldName[] = ['email', 'password'];
const SIGNUP_STEPS: FieldName[] = ['email', 'password', 'password_confirmation', 'username'];

export default function Login({ initialMode = "login", setUser }: {
  initialMode?: "login" | "signup";
  setUser: (user: AuthUser) => void;
}) {
  const [mode, setMode] = useState<"login" | "signup" | "password-reset">(initialMode);
  const [step, setStep] = useState(0);
  const [isTouched, setIsTouched] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [presentToast] = useIonToast();
  const history = useHistory();
  const location = useLocation<{ from?: string }>();

  const isLogin = mode === "login";
  const steps = isLogin ? LOGIN_STEPS : SIGNUP_STEPS;
  const isValid = step >= steps.length - 1;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const resolver: Resolver<RegisterBody> = useCallback(
    async (values, context, options) => {
      const schema = modeRef.current === 'login'
        ? authSchema.login
        : modeRef.current === 'password-reset'
        ? authSchema.forgotPassword
        : authSchema.register;
      return (zodResolver(schema) as unknown as Resolver<RegisterBody>)(values, context, options);
    }, []
  );

  const { control, handleSubmit, formState: { errors, isValid: isFormValid }, trigger, reset, getValues, setError } = useForm<RegisterBody>({
    resolver,
    mode: "onChange"
  });

  const handleNext = async () => {
    if (isValid) return;

    if (step === 2) {
      const { password, password_confirmation } = getValues();
      const valid = await trigger('password_confirmation');
      if (!valid) { setIsTouched(true); return; }
      if (password !== password_confirmation) {
        setError('password_confirmation', { message: 'Passwords do not match' });
        setIsTouched(true);
        return;
      }
      setStep(s => s + 1);
      return;
    }

    const valid = await trigger(steps[step]);
    if (valid) setStep(s => s + 1);
    setIsTouched(!valid);
  };

  const onSubmit = async (data: LoginBody | RegisterBody) => {
    setAuthError(null);
    const params = new URLSearchParams(location.search);
    const activationToken = params.get('token');

    try {
      if (isLogin) {
        if (activationToken) {
          const activation = await activateUser(activationToken);
          if ('error' in activation) {
            setAuthError(activation.error);
            return;
          }
        }

        const res = await loginUser(data as LoginBody);
        if ('error' in res) {
          setAuthError(res.error);
          return;
        }
        setUser(res);
        history.replace(location.state?.from ?? '/home');
      } else {
        const res = await signupUser(data as RegisterBody);
        if ('error' in res) {
          setAuthError(res.error);
          return;
        }
        console.log("signup : ", res);
        presentToast({
          message: res.message|| 'Un email de réinitialisation a été envoyé si l\'email existe.' ,
          duration: 3000,
          color: 'success',
          position: 'top',
        });


      }

    } catch {
      setAuthError('Une erreur est survenue, réessaie.');
    }
  };

  const onResetPassword = async (data: { email: string }) => {
    setAuthError(null);
    try {
      const res = await sendPasswordResetEmail(data);

      if (res.error) {
        setAuthError(res.error || 'Une erreur est survenue, réessaie.');
          presentToast({
          message: res.message || 'Une erreur est survenue, réessaie.',
          duration: 3000,
          color: 'danger',
          position: 'top',
        });
        return;
      }

        presentToast({
        message: res.message || 'Un email de réinitialisation a été envoyé si l\'email existe.' ,
        duration: 3000,
        color: 'success',
        position: 'top',
      });
    } catch {
      setAuthError('Une erreur est survenue, réessaie.');
    }
  }

  const handleGoogleOauth = () => {
    setAuthError(null);
    window.location.assign(buildGoogleOauthUrl(location.state?.from ?? '/home'));
  };

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className="ion-padding auth-page">
          <div className="auth-card">

            <h1>{isLogin ? "Welcome back" : mode === "password-reset" ? "Reset your password" : "Subscribe to Music-Room"}</h1>

            <form
              className="auth-form"
              onSubmit={handleSubmit(onSubmit)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                if (mode === 'password-reset') { e.preventDefault(); handleSubmit(onResetPassword)(); return; }
                if (!isValid) { e.preventDefault(); handleNext(); }
              }}
            >

              {mode !== "password-reset" &&
                <Controller
                  control={control}
                  name="email"
                  render={({ field }) => (
                    <div>
                      <p>email address</p>
                      <IonInput
                        type="email"
                        fill="outline"
                        clearInput={true}
                        class="custom"
                        className={`${step > 0 && 'ion-valid'} ${step === 0 && isTouched && 'ion-invalid ion-touched'}`}
                        labelPlacement="stacked"
                        placeholder="name@domain.com"
                        enterkeyhint="next"
                        value={field.value}
                        errorText={step === 0 && isTouched && field.value ? errors.email?.message : undefined}
                        onIonInput={(e) => { field.onChange(e.detail.value); setAuthError(null) }}
                        onIonBlur={field.onBlur}
                      />
                    </div>
                  )}
                />}

              {(step >= 1 && mode !== "password-reset") &&
                <Controller
                  control={control}
                  name="password"
                  render={({ field }) => (
                    <div>
                      <p>password</p>
                      <IonInput
                        type="password"
                        autocomplete="current-password"
                        fill="outline"
                        class="custom"
                        className={`${step > 1 && 'ion-valid'} ${step === 1 && isTouched && 'ion-invalid ion-touched'}`}
                        labelPlacement="stacked"
                        enterkeyhint="next"
                        value={field.value}
                        errorText={step === 1 && isTouched && field.value ? errors.password?.message : undefined}
                        onIonInput={(e) => { field.onChange(e.detail.value); setAuthError(null) }}
                        onIonBlur={field.onBlur}
                      >
                        <IonInputPasswordToggle slot="end"></IonInputPasswordToggle>
                      </IonInput>
                      {isLogin && (
                        <div>
                          <button type="button" onClick={() => setMode("password-reset")}>Mot de passe oublié ?</button>
                        </div>
                      )}
                    </div>
                  )}
                />}

              {mode === "password-reset" &&
                <div className="auth-form">

                  <Controller
                    control={control}
                    name="email"
                    render={({ field }) => (
                      <div>
                        <p>email address</p>
                        <IonInput
                          type="email"
                          fill="outline"
                          clearInput={true}
                          class="custom"
                          className={`${isTouched && 'ion-invalid ion-touched'}`}
                          labelPlacement="stacked"
                          enterkeyhint="next"
                          value={field.value}
                          errorText={isTouched && field.value ? errors.email?.message : undefined}
                          onIonInput={(e) => { field.onChange(e.detail.value); setAuthError(null) }}
                          onIonBlur={field.onBlur}
                        />
                      </div>
                    )}
                  />
                  <IonButton type="button" disabled={!isFormValid} onClick={handleSubmit(onResetPassword)}>Envoyer le lien de réinitialisation</IonButton>

                </div>
              }

              {(mode === "signup" && step >= 2) &&
                <Controller
                  control={control}
                  name="password_confirmation"
                  render={({ field }) => (
                    <div>
                      <p>confirm your password</p>
                      <IonInput
                        type="password"
                        autocomplete="new-password"
                        fill="outline"
                        class="custom"
                        className={`${step > 2 && 'ion-valid'} ${step === 2 && isTouched && 'ion-invalid ion-touched'}`}
                        labelPlacement="stacked"
                        enterkeyhint="next"
                        value={field.value}
                        errorText={step === 2 && isTouched && field.value ? errors.password_confirmation?.message : undefined}
                        onIonInput={(e) => { field.onChange(e.detail.value); setAuthError(null); }}
                        onIonBlur={field.onBlur}
                      >
                        <IonInputPasswordToggle slot="end"></IonInputPasswordToggle>
                      </IonInput>
                    </div>
                  )}
                />}

              {(mode === "signup" && step >= 3) &&
                <Controller
                  name="username"
                  control={control}
                  render={({ field, fieldState }) => (
                    <div>
                      <p>username</p>
                      <IonInput
                        fill="outline"
                        clearInput={true}
                        class="custom"
                        className={`${fieldState.isDirty && !fieldState.error ? 'ion-valid' : ''} ${fieldState.isTouched && fieldState.error ? 'ion-invalid ion-touched' : ''}`}
                        labelPlacement="stacked"
                        placeholder="username"
                        enterkeyhint="done"
                        value={field.value}
                        errorText={fieldState.isTouched && field.value ? fieldState.error?.message : undefined}
                        onIonInput={(e) => { field.onChange(e.detail.value); setAuthError(null); }}
                        onIonBlur={field.onBlur}
                      />
                    </div>
                  )}
                />}

              {authError && (<p style={{ color: 'red' }}>{authError}</p>)}

              {mode !== "password-reset" && (
                isValid
                  ? <IonButton type="submit" disabled={!isFormValid}>Validate</IonButton>
                  : <IonButton onClick={handleNext}>Next</IonButton>
              )}

              <p className="auth-divider">ou</p>

              <IonButton type="button" fill="outline" onClick={handleGoogleOauth}>
                {"Continuer avec Google"}
              </IonButton>

            </form>

            <p className='auth-switch'>
              {isLogin ? "Pas encore de compte ?" : "Déjà un compte ?"}
              <button onClick={() => {
                setMode(isLogin ? "signup" : "login");
                setStep(0);
                setIsTouched(false);
                setAuthError(null);
                reset();
              }}>
                {isLogin ? "S'inscrire" : "Se connecter"}
              </button>
            </p>
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
}
