import { Capacitor } from '@capacitor/core';
import { readStoredAuthSession } from '@/shared/authSessionStorage';

// EventSource can't send an Authorization header - only cookies - so on
// native (where the app authenticates via a Bearer token instead of a
// cookie the WebView can't share with the API's origin) the token rides as
// a query param instead. The backend's withStreamAuth accepts it there.
export function createAuthedEventSource(url: string): EventSource {
  if (Capacitor.isNativePlatform()) {
    const session = readStoredAuthSession();
    if (session) {
      const authedUrl = new URL(url);
      authedUrl.searchParams.set('token', session.accessToken);
      return new EventSource(authedUrl.toString(), { withCredentials: true });
    }
  }

  return new EventSource(url, { withCredentials: true });
}
