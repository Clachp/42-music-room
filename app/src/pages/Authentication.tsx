import {
  IonContent,
  IonButton,
  IonHeader,
  IonPage,
  IonInput,
} from '@ionic/react';
import { useForm, Controller } from 'react-hook-form';
import { useState } from 'react';
import { yupResolver } from "@hookform/resolvers/yup"
import * as yup from "yup"
import "./Auth.css"

type FieldName = 'email' | 'password' | 'confirmPassword' | 'name';
const LOGIN_STEPS:  FieldName[] = ['email', 'password'];
const SIGNUP_STEPS: FieldName[] = ['email', 'password', 'confirmPassword', 'name'];

export default function Authentication({ initialMode = "login" }: { initialMode?: "login" | "signup" }) {
  const schema = yup.object().shape({
    name: yup.string().required('Name is required'),
    email: yup.string().email('wrong format').required('email is required'),
    password: yup.string().required('Password is required').min(6),
    confirmPassword: yup.string().required('Confirm Password is required').oneOf([yup.ref('password')], 'Passwords must match'),
  });

  const { control, handleSubmit, formState: { errors }, trigger } = useForm({
    resolver: yupResolver(schema),
    mode: "onTouched"
  });
  const [mode, setMode] = useState<string>(initialMode);
  const [step, setStep] = useState(0);
  const [isTouched, setIsTouched] = useState(false);

  const isLogin = mode === "login";
  const steps = isLogin ? LOGIN_STEPS : SIGNUP_STEPS;
  const isValid = step >= steps.length;

  const handleNext = async () => {
    if (isValid) return;
    const valid = await trigger(steps[step]);
    if (valid) setStep(s => s + 1);
    setIsTouched(!valid);
  };

  type FormData = yup.InferType<typeof schema>;

  const onSubmit = (data: FormData) => {
    console.log(data);
  };

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className="ion-padding auth-page">

          {/* <IonHeader collapse="condense">  ios */}
          <IonHeader>
            <h1>
              {isLogin ? "Welcome back !" : "Subscribe to Music-Room !"}
            </h1>
          </IonHeader>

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
                      onIonInput={(e) => field.onChange(e.detail.value)}
                      onIonBlur={field.onBlur}
                    />
                  </div>
                )}
              />}

            {(mode === "signup" && step >= 2) &&
              <Controller
                control={control}
                name="confirmPassword"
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
                      errorText={errors.confirmPassword?.message}
                      onIonInput={(e) => field.onChange(e.detail.value)}
                      onIonBlur={field.onBlur}
                    />
                  </div>
                )}
              />}

            {(mode === "signup" && step >= 3) &&
              <Controller
                name="name"
                control={control}
                render={({ field }) => (
                  <div>
                    <p>name</p>
                    <IonInput
                      fill="outline"
                      clearInput={true}
                      class="custom"
                      className={`${step > 3 && 'ion-valid'} ${step === 3 && isTouched && 'ion-invalid ion-touched'}`}
                      labelPlacement="stacked"
                      placeholder="name"
                      enterkeyhint="done"
                      value={field.value}
                      errorText={errors.name?.message}
                      onIonInput={(e) => field.onChange(e.detail.value)}
                      onIonBlur={field.onBlur}
                    />
                  </div>
                )}
              />}

            {isValid
              ? <IonButton type="submit">Validate</IonButton>
              : <IonButton onClick={handleNext}>Next</IonButton>}

            <p>ou</p>

            {isLogin
              ? <IonButton>Continuer avec Google</IonButton>
              : !isLogin && <IonButton>S'inscrire avec Google</IonButton>}

          </form>

          <p className='auth-switch'>
            {isLogin ? "Pas encore de compte ?" : "Déjà un compte ?"}
            <button onClick={() => {
              setMode(isLogin ? "signup" : "login");
              setStep(0);
              setIsTouched(false);
            }}>
              {isLogin ? "S'inscrire" : "Se connecter"}
            </button>
          </p>
        </div>
      </IonContent>
    </IonPage>
  );
}
