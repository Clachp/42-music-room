import { Geolocation } from '@capacitor/geolocation';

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
