import { prisma } from '@lib/prisma';
import { AuthenticationError, BadRequestError, NotFoundError } from '@lib/errors';
import { withBody } from '@lib/validate';
import authConfig from '@lib/auth.config';
import authSchema from 'validations/auth.schema';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { UserService } from '@services/UserService';
import { json } from '@lib/response';
import { handleError } from '@lib/errors';

const userService = new UserService();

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

export class AuthHandler {

  static login = withBody(
    authSchema.login,
    async (_req, _params, body) => {
      try {
        const user = await userService.getUserByMail(body.email);
        if (!user) throw new NotFoundError('User');

        const valid = await Bun.password.verify(body.password, user.passwordHash);
        if (!valid) throw new AuthenticationError('Invalid credentials');

        const accessToken = jwt.sign(
          { userId: user.id },
          authConfig.secret,
          { expiresIn: ACCESS_TOKEN_MAX_AGE }
        );
        const refreshToken = jwt.sign(
          { userId: user.id },
          authConfig.refresh_secret,
          { expiresIn: REFRESH_TOKEN_MAX_AGE }
        );

        await prisma.refreshToken.create({
          data: {
            token: refreshToken,
            userId: user.id,
            expiresAt: new Date(Date.now() + REFRESH_TOKEN_MAX_AGE * 1000),
          },
        });

        const headers = new Headers({ 'Content-Type': 'application/json' });
        headers.append('Set-Cookie', `accessToken=${accessToken}; HttpOnly; SameSite=Strict; Max-Age=${ACCESS_TOKEN_MAX_AGE}; Path=/`);
        headers.append('Set-Cookie', `refreshToken=${refreshToken}; HttpOnly; SameSite=Strict; Max-Age=${REFRESH_TOKEN_MAX_AGE}; Path=/`);

        return new Response(
          JSON.stringify({ id: user.id, email: user.email, name: user.name }),
          { status: 200, headers }
        );
      } catch (err) {
        return handleError(err);
      }
    }
  );

  static register = withBody(
    authSchema.register,
    async (_req, _params, body) => {
      try {
        const existing = await userService.getUserByMail(body.email);
        if (existing) throw new BadRequestError('Email already in use');

        const user = await userService.addUser({
          email: body.email,
          name: body.username,
          password: body.password,
        });
        return json(user, 201);
      } catch (err) {
        return handleError(err);
      }
    }
  );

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
