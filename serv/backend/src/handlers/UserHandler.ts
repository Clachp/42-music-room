import { BadRequestError, NotFoundError } from '@lib/errors';
import { UserService } from '@services/UserService';
import { withBody, type ValidatedHandler } from '@middlewares/validate.body.middleware';
import { userSchemas } from '@shared/validations/user.schema';
import type { CreateUserInput } from '@shared/validations/user.schema';
import { json } from '@lib/response';
import { handleError } from '@lib/errors';
import type { UpdateBody } from '@shared/validations/auth.schema';
import { setHeader } from './AuthHandler';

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

  static updateUser: ValidatedHandler<UpdateBody> =
    async (_req, params, body) => {
      try {
        console.log("body = ", body);
        if (!params.id) throw new BadRequestError('Missing user id');

        const existing = await userService.getUser(params.id);
        if (!existing) throw new NotFoundError('User not found');

        if (body.email && body.email !== existing.email) {
          const emailTaken = await userService.getUserByMail(body.email);
          if (emailTaken) throw new BadRequestError('Email already in use');
        }

        const user = await userService.updateUser(params.id, body);
        return new Response(
          JSON.stringify({ id: user.id, email: user.email, name: user.name }),
          { status: 200 }
        );
      } catch (err) {
        return handleError(err);
      }
    };



  static deleteUser = async (_req: Request, params: Record<string, string>): Promise<Response> => {
    try {

      if (!params.id) throw new BadRequestError('Missing user id');
      await userService.deleteUser(params.id);

      const headers = setHeader(null, null, 0, 0)
      return new Response(
        JSON.stringify({ message: 'User deleted successfully' }),
        { status: 200, headers }
      );
    } catch (err) {
      return handleError(err);
    }
  };

}
