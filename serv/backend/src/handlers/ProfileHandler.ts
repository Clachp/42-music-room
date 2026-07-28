import { ProfileService } from "@services/ProfileService";
import { SpotifyService } from "@services/SpotifyService";
import { getUser } from "@middlewares/auth.middleware";
import { handleError, BadRequestError, AuthenticationError, ForbiddenError } from "@lib/errors";
import { json } from "@lib/response";
import type { ValidatedHandler } from "@middlewares/validate.body.middleware";
import type { UpdateProfileInput } from "@shared/validations/profile.schema";

export class ProfileHandler {
  static get = async (req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();
      if (!params.id) throw new BadRequestError("Missing user id");

      const profile = await ProfileService.getProfile(params.id, user.id);
      return json(profile);
    } catch (err) {
      return handleError(err);
    }
  };

  static update: ValidatedHandler<UpdateProfileInput> = async (req, params, body) => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();
      if (!params.id) throw new BadRequestError("Missing user id");
      if (params.id !== user.id) throw new ForbiddenError("You can only edit your own profile");

      const profile = await ProfileService.updateProfile(user.id, body);
      return json(profile);
    } catch (err) {
      return handleError(err);
    }
  };

  static getGenreSeeds = async (req: Request): Promise<Response> => {
    try {
      const user = getUser(req);
      if (!user) throw new AuthenticationError();

      const genres = await SpotifyService.getAvailableGenreSeeds(user.id);
      return json({ genres });
    } catch (err) {
      return handleError(err);
    }
  };
}
