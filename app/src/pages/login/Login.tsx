import {
  IonContent,
  IonButton,
  IonPage,
  IonInput,
} from '@ionic/react';
import { useForm, Controller } from 'react-hook-form';
import type { Resolver } from 'react-hook-form';
import { useState, useRef, useCallback } from 'react';
import { yupResolver } from "@hookform/resolvers/yup"
import * as yup from "yup"
import "./Login.css"
import { loginUser, signupUser } from '@services/Authentication.service';


type FieldName = 'email' | 'password' | 'password_confirmation' | 'username';
const LOGIN_STEPS: FieldName[] = ['email', 'password'];
const SIGNUP_STEPS: FieldName[] = ['email', 'password', 'password_confirmation', 'username'];

const loginSchema = yup.object({
  email: yup.string().email('Invalid email format').required('Email is required'),
  password: yup.string().required('Password is required'),
});

const signupSchema = yup.object({
  email: yup.string().email('Invalid email format').required('Email is required'),
  password: yup.string()
    .required('Password is required')
    .min(8, 'At least 8 characters')
    .matches(/[A-Z]/, 'Must include an uppercase letter')
    .matches(/[a-z]/, 'Must include a lowercase letter')
    .matches(/[0-9]/, 'Must include a number')
    .matches(/[@$!%*?&]/, 'Must include a special character (@$!%*?&)'),
  password_confirmation: yup.string()
    .required('Please confirm your password')
    .oneOf([yup.ref('password')], 'Passwords must match'),
  username: yup.string()
    .required('Username is required')
    .min(6, 'At least 6 characters')
    .max(20, 'Max 20 characters')
    .matches(/^[a-zA-Z0-9_-]+$/, 'Letters, numbers, hyphens and underscores only')
    .test('not-only-numbers', 'Username cannot be only numbers', val => !!val && !/^\d+$/.test(val)),
});

type LoginData = yup.InferType<typeof loginSchema>;
type SignupData = yup.InferType<typeof signupSchema>;

type User = { id: string; email: string; name: string | null };

export default function Login({ initialMode = "login", setUser }: {
  initialMode?: "login" | "signup";
  setUser: (user: User) => void;

}) {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [step, setStep] = useState(0);
  const [isTouched, setIsTouched] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isLogin = mode === "login";
  const steps = isLogin ? LOGIN_STEPS : SIGNUP_STEPS;
  const isValid = step >= steps.length - 1;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const resolver: Resolver<SignupData> = useCallback(
    async (values, context, options) => {
      const schema = modeRef.current === 'login' ? loginSchema : signupSchema;
      return (yupResolver(schema) as unknown as Resolver<SignupData>)(values, context, options);
    },
    []
  );

  const { control, handleSubmit, formState: { errors }, trigger } = useForm<SignupData>({
    resolver,
    mode: "onTouched"
  });

  const handleNext = async () => {
    if (isValid) return;
    const valid = await trigger(steps[step]);
    if (valid) setStep(s => s + 1);
    setIsTouched(!valid);
  };

  const onSubmit = async (data: LoginData | SignupData) => {
    setAuthError(null);
    try {
      const res = isLogin
        ? await loginUser(data as LoginData)
        : await signupUser(data as SignupData);

      if (res.error) {
        setAuthError(res.error);
        return;
      }

      setUser(res);
    } catch {
      setAuthError('Une erreur est survenue, réessaie.');
    }
  };

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className="ion-padding auth-page">
          <div className="auth-card">

            <h1>{isLogin ? "Welcome back" : "Subscribe to Music-Room"}</h1>
  
            <form
              className="auth-form"
              onSubmit={handleSubmit(onSubmit)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !isValid) { e.preventDefault(); handleNext(); } }}
            >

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
                      errorText={errors.email?.message}
                      onIonInput={(e) => field.onChange(e.detail.value)}
                      onIonBlur={() => setIsTouched(true)}
                    />
                  </div>
                )}
              />

              {step >= 1 &&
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
                        clearInput={true}
                        class="custom"
                        className={`${step > 1 && 'ion-valid'} ${step === 1 && isTouched && 'ion-invalid ion-touched'}`}
                        labelPlacement="stacked"
                        placeholder="xxxxxxxxxxx"
                        enterkeyhint="next"
                        value={field.value}
                        errorText={errors.password?.message}
                        onIonInput={(e) => {field.onChange(e.detail.value);setAuthError(null);}}
                        onIonBlur={field.onBlur}
                      />
                    </div>
                  )}
                />}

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
                        clearInput={true}
                        class="custom"
                        className={`${step > 2 && 'ion-valid'} ${step === 2 && isTouched && 'ion-invalid ion-touched'}`}
                        labelPlacement="stacked"
                        placeholder="xxxxxxxxxxx"
                        enterkeyhint="next"
                        value={field.value}
                        errorText={errors.password_confirmation?.message}
                        onIonInput={(e) => field.onChange(e.detail.value)}
                        onIonBlur={field.onBlur}
                      />
                    </div>
                  )}
                />}

              {(mode === "signup" && step >= 3) &&
                <Controller
                  name="username"
                  control={control}
                  render={({ field }) => (
                    <div>
                      <p>username</p>
                      <IonInput
                        fill="outline"
                        clearInput={true}
                        class="custom"
                        className={`${step > 3 && 'ion-valid'} ${step === 3 && isTouched && 'ion-invalid ion-touched'}`}
                        labelPlacement="stacked"
                        placeholder="username"
                        enterkeyhint="done"
                        value={field.value}
                        errorText={errors.username?.message}
                        onIonInput={(e) => field.onChange(e.detail.value)}
                        onIonBlur={field.onBlur}
                      />
                    </div>
                  )}
                />}

              {authError && (<p style={{ color: 'red' }}>{authError}</p>)}

              {isValid
                ? <IonButton type="submit">Validate</IonButton>
                : <IonButton onClick={handleNext}>Next</IonButton>}

              <p className="auth-divider">ou</p>

              <IonButton fill="outline">
                {isLogin ? "Continuer avec Google" : "S'inscrire avec Google"}
              </IonButton>

            </form>

            <p className='auth-switch'>
              {isLogin ? "Pas encore de compte ?" : "Déjà un compte ?"}
              <button onClick={() => {
                setMode(isLogin ? "signup" : "login");
                setStep(0);
                setIsTouched(false);
                setAuthError(null);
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
