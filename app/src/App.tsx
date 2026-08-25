import { Route, Redirect } from "react-router-dom";
import { IonApp, IonRouterOutlet, setupIonicReact } from "@ionic/react";
import { IonReactRouter } from "@ionic/react-router";
import Home from "@pages/home/Home";
import Room from "@pages/room/Room";
import Playlist from "@pages/playlist/Playlist";
import Profile from "@pages/profile/Profile";
import SearchPage from "@pages/search/SearchPage";
import Login from "@pages/login/Login";
import ResetPassword from "@pages/ResetPassword";
import DelegationList from "@pages/delegation/DelegationList";
import DelegationControl from "@pages/delegation/DelegationControl";
import DelegationInvite from "@pages/delegation/DelegationInvite";
import { AuthProvider, useAuth } from "@context/AuthContext";
import NotFound from "@pages/404/404";

/* Core CSS required for Ionic components to work properly */
import "@ionic/react/css/core.css";

/* Basic CSS for apps built with Ionic */
import "@ionic/react/css/normalize.css";
import "@ionic/react/css/structure.css";
import "@ionic/react/css/typography.css";

/* Optional CSS utils that can be commented out */
import "@ionic/react/css/padding.css";
import "@ionic/react/css/float-elements.css";
import "@ionic/react/css/text-alignment.css";
import "@ionic/react/css/text-transformation.css";
import "@ionic/react/css/flex-utils.css";
import "@ionic/react/css/display.css";

/**
 * Ionic Dark Mode
 * -----------------------------------------------------
 * For more info, please see:
 * https://ionicframework.com/docs/theming/dark-mode
 */

/* import '@ionic/react/css/palettes/dark.always.css'; */
/* import '@ionic/react/css/palettes/dark.class.css'; */
import "@ionic/react/css/palettes/dark.system.css";

/* Theme variables */
import "./theme/variables.css";
import VerifyEmail from "./pages/VerifyEmail";
import { SpotifySessionProvider } from "./context/SpotifySessionContext";

setupIonicReact();

function PrivateRoute({
  children,
  ...rest
}: React.PropsWithChildren<React.ComponentProps<typeof Route>>) {
  const { user, loading } = useAuth();

  if (loading) return null;

  return (
    <Route {...rest}>
      {user && user.emailVerified ? children : <Redirect to="/login" />}
    </Route>
  );
}

function AppRoutes() {
  const { setUser } = useAuth();

  return (
    <IonRouterOutlet>
      <Route exact path="/login">
        <Login initialMode="login" setUser={setUser} />
      </Route>
      <Route exact path="/signup">
        <Login initialMode="signup" setUser={setUser} />
      </Route>
      <Route exact path="/verify-email">
        <VerifyEmail />
      </Route>
      <Route exact path="/reset-password">
        <ResetPassword />
      </Route>
      <PrivateRoute exact path="/home">
        <Home />
      </PrivateRoute>
      <PrivateRoute exact path="/search">
        <SearchPage />
      </PrivateRoute>
      <PrivateRoute exact path="/room/:roomId">
        <Room />
      </PrivateRoute>
      <PrivateRoute exact path="/delegation">
        <DelegationList />
      </PrivateRoute>
      <PrivateRoute exact path="/playlist/:id">
        <Playlist />
      </PrivateRoute>
      <PrivateRoute exact path="/profile/:userId">
        <Profile />
      </PrivateRoute>
      <PrivateRoute exact path="/delegation/new">
        <DelegationInvite />
      </PrivateRoute>
      <PrivateRoute exact path="/delegation/:id/control">
        <DelegationControl />
      </PrivateRoute>
      <Route exact path="/404">
        <NotFound />
      </Route>
      <Route exact path="/">
        <Redirect to="/home" />
      </Route>
    </IonRouterOutlet>
  );
}

const App: React.FC = () => (
  <IonReactRouter basename={import.meta.env.BASE_URL}>
    <IonApp>
      <AuthProvider>
        <SpotifySessionProvider>
          <AppRoutes />
        </SpotifySessionProvider>
      </AuthProvider>
    </IonApp>
  </IonReactRouter>
);

export default App;
