import { Geolocation } from '@capacitor/geolocation';

/**
 * Watches the device position and invokes `onUpdate` with each new fix, so
 * callers can keep a "live" location up to date (e.g. for PRESENT-mode event
 * check-ins) instead of relying on a single one-off read. Returns a function
 * that stops watching.
 */
export function watchCurrentCoordinates(
  onUpdate: (coordinates: { latitude: number; longitude: number }) => void,
  onError?: (error: unknown) => void
): () => void {
  let watchId: string | null = null;
  let cancelled = false;

  void Geolocation.requestPermissions().catch(() => {
    // requestPermissions has limited support on web; watchPosition below
    // will still trigger the browser's own permission prompt if needed.
  });

  Geolocation.watchPosition({ enableHighAccuracy: false, timeout: 10_000 }, (position, error) => {
    if (error) {
      onError?.(error);
      return;
    }
    if (position) {
      onUpdate({ latitude: position.coords.latitude, longitude: position.coords.longitude });
    }
  })
    .then((id) => {
      if (cancelled) {
        void Geolocation.clearWatch({ id });
        return;
      }
      watchId = id;
    })
    .catch((error) => onError?.(error));

  return () => {
    cancelled = true;
    if (watchId) {
      void Geolocation.clearWatch({ id: watchId });
    }
  };
}

export async function getCurrentCoordinates(): Promise<{ latitude: number; longitude: number }> {
  await Geolocation.requestPermissions().catch(() => {
    // requestPermissions has limited support on web; getCurrentPosition below
    // will still trigger the browser's own permission prompt if needed.
  });

  const position = await Geolocation.getCurrentPosition({
    enableHighAccuracy: false,
    timeout: 10_000,
  });

  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
  };
}
