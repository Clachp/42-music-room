import { GeoService } from "@services/GeoService";
import { getUser } from "@middlewares/auth.middleware";
import { handleError, BadRequestError, AuthenticationError } from "@lib/errors";
import { json } from "@lib/response";

export class GeoHandler {
  static reverse = async (req: Request): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const url = new URL(req.url);
      const lat = Number(url.searchParams.get("lat"));
      const lon = Number(url.searchParams.get("lon"));

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        throw new BadRequestError("Invalid coordinates");
      }

      const location = await GeoService.reverseGeocode(lat, lon);
      return json({ location });
    } catch (err) {
      return handleError(err);
    }
  };
}
