import { prisma } from '@lib/prisma';
import { AuthenticationError, BadRequestError, NotFoundError } from '@lib/errors';
import { withBody } from '@middlewares/validate.body.middleware';
import authConfig from '@lib/auth.config';
import authSchema from 'validations/auth.schema';
import type { LoginBody, RegisterBody } from 'validations/auth.schema'
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { UserService } from '@services/UserService';
import { json } from '@lib/response';
import { handleError } from '@lib/errors';
import { AuthService } from '@services/AuthService';
import { getUser } from '@middlewares/auth.middleware';
import type { ValidatedHandler } from '@middlewares/validate.body.middleware'

const userService = new UserService();
const authService = new AuthService();

const ACCESS_TOKEN_MAX_AGE = 15 * 60;           // 15 minutes (seconds)
const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60; // 7 days (seconds)

function getCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get('Cookie') ?? '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key?.trim() === name) return rest.join('=').trim();
  }
  return undefined;
}

function setHeader(accessToken: string, refreshToken: string): Headers {
  const headers = new Headers({ 'Content-Type': 'application/json' });

  headers.append('Set-Cookie', `accessToken=${accessToken}; HttpOnly; SameSite=Strict; Max-Age=${ACCESS_TOKEN_MAX_AGE}; Path=/`);
  headers.append('Set-Cookie', `refreshToken=${refreshToken}; HttpOnly; SameSite=Strict; Max-Age=${REFRESH_TOKEN_MAX_AGE}; Path=/`);

  return headers;
}

export class AuthHandler {

  static login: ValidatedHandler<LoginBody> =
    async (_req, _params, body) => {
      try {
        const user = await userService.getUserByMail(body.email);
        if (!user) throw new NotFoundError('User');

        const valid = await Bun.password.verify(body.password, user.passwordHash);
        if (!valid)
          throw new AuthenticationError('Invalid credentials');

        const accessToken = authService.createAccessToken(user.id);
        const refreshToken = await authService.createRefreshToken(user.id);
        const headers = setHeader(accessToken, refreshToken);

        return new Response(
          JSON.stringify({ id: user.id, email: user.email, name: user.name }),
          { status: 200, headers }
        );

      } catch (err) {
        return handleError(err);
      }
    }


  static register: ValidatedHandler<RegisterBody> =
    async (_req, _params, body) => {
      try {
        const existing = await userService.getUserByMail(body.email);
        if (existing) throw new BadRequestError('Email already in use');

        const user = await userService.addUser({
          email: body.email,
          name: body.username,
          password: body.password,
        });

        const accessToken = authService.createAccessToken(user.id);
        const refreshToken = await authService.createRefreshToken(user.id);
        const headers = setHeader(accessToken, refreshToken);


        return new Response(
          JSON.stringify({ id: user.id, email: user.email, name: user.name }),
          { status: 201, headers }
        );
      } catch (err) {
        return handleError(err);
      }
    }

  static me = async (req: Request, _params: Record<string, string>): Promise<Response> => {
    try {
      const authUser = getUser(req);
      if (!authUser) throw new AuthenticationError('Unauthorized');

      const user = await userService.getUser(authUser.id);
      if (!user) throw new NotFoundError('User');

      return json(user);
    } catch (err) {
      return handleError(err);
    }
  };

  static logout = async (req: Request, _params: Record<string, string>): Promise<Response> => {
    try {
      const token = getCookie(req, 'refreshToken');
      if (token) {
        await prisma.refreshToken.updateMany({
          where: { token },
          data: { revoked: true },
        });
      }

      const headers = new Headers({ 'Content-Type': 'application/json' });
      headers.append('Set-Cookie', 'accessToken=; HttpOnly; SameSite=Strict; Max-Age=0; Path=/');
      headers.append('Set-Cookie', 'refreshToken=; HttpOnly; SameSite=Strict; Max-Age=0; Path=/');

      return new Response(
        JSON.stringify({ message: 'Logged out successfully' }),
        { status: 200, headers }
      );
    } catch (err) {
      return handleError(err);
    }
  };

  static refreshToken = async (req: Request, _params: Record<string, string>): Promise<Response> => {
    try {
      const token = getCookie(req, 'refreshToken');
      if (!token) throw new AuthenticationError('No refresh token');

      const stored = await prisma.refreshToken.findUnique({ where: { token } });
      if (!stored || stored.revoked || stored.expiresAt < new Date()) {
        throw new AuthenticationError('Refresh token invalid or expired');
      }

      let payload: JwtPayload;
      try {
        payload = jwt.verify(token, authConfig.refresh_secret) as JwtPayload;
      } catch {
        throw new AuthenticationError('Invalid refresh token');
      }

      const accessToken = jwt.sign(
        { userId: payload['userId'] },
        authConfig.secret,
        { expiresIn: ACCESS_TOKEN_MAX_AGE }
      );

      const headers = new Headers({ 'Content-Type': 'application/json' });
      headers.append('Set-Cookie', `accessToken=${accessToken}; HttpOnly; SameSite=Strict; Max-Age=${ACCESS_TOKEN_MAX_AGE}; Path=/`);

      return new Response(
        JSON.stringify({ message: 'Token refreshed' }),
        { status: 200, headers }
      );
    } catch (err) {
      return handleError(err);
    }
  };
}

export default AuthHandler;
