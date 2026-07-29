const NOMINATIM_REVERSE_URL = "https://nominatim.openstreetmap.org/reverse";

type NominatimReverseResponse = {
  address?: {
    city?: string;
    town?: string;
    village?: string;
    country?: string;
  };
};

export class GeoService {
  static async reverseGeocode(lat: number, lon: number): Promise<string> {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      format: "jsonv2"
    });

    const response = await fetch(`${NOMINATIM_REVERSE_URL}?${params.toString()}`, {
      headers: { "User-Agent": "music-room-app" }
    });

    if (!response.ok) {
      throw new Error("Reverse geocoding failed.");
    }

    const data = await response.json() as NominatimReverseResponse;
    const city = data.address?.city ?? data.address?.town ?? data.address?.village;

    return [city, data.address?.country].filter(Boolean).join(", ");
  }
}
