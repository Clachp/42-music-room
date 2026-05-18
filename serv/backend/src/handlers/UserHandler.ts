import { ApiError, BadRequestError, NotFoundError } from '@lib/errors';
import { UserService } from '@services/UserService';
import { withBody } from '@middlewares/validate.body.middleware';
import { userSchemas } from '@shared/validations/user.schema';
import type { CreateUserInput, UpdateUserInput } from '@shared/validations/user.schema';
import { json } from '@lib/response';
import { handleError } from '@lib/errors';

const userService = new UserService();

export class UserHandler {
  static getUsers = async (_req: Request): Promise<Response> => {
    try {
      const users = await userService.getUsers();
      return json(users);
    } catch (err) {
      return handleError(err);
    }
  };

  static getUser = async (_req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      if (!params.id) throw new BadRequestError('Missing user id');
      const user = await userService.getUser(params.id);
      if (!user) throw new NotFoundError('User');
      return json(user);
    } catch (err) {
      return handleError(err);
    }
  };


    static createUser = withBody(
    userSchemas.createUser,
    async (_req, _params, body: CreateUserInput) => {
      try {
        const user = await userService.addUser(body);
        return json(user, 201);
      } catch (err) {
        return handleError(err);
      }
    }
  );

    static updateUser = withBody(
    userSchemas.updateUser,
    async (_req, params, body: UpdateUserInput) => {
      try {
        if (!params.id) throw new BadRequestError('Missing user id');
        const user = await userService.updateUser(params.id, body);
        return json(user);
      } catch (err) {
        return handleError(err);
      }
    }
  );


  static deleteUser = async (_req: Request, params: Record<string, string>): Promise<Response> => {
    try {
      if (!params.id) throw new BadRequestError('Missing user id');
      await userService.deleteUser(params.id);
      return new Response(null, { status: 204 });
    } catch (err) {
      return handleError(err);
    }
  };

}
