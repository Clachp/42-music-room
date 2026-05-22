import { prisma } from '@lib/prisma';
import { AuthenticationError, BadRequestError, NotFoundError } from '@lib/errors';
import authConfig from '@lib/auth.config';
import type { LoginBody, RegisterBody, ResetBody } from '@shared/validations/auth.schema';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { UserService } from '@services/UserService';
import { json } from '@lib/response';
import { handleError } from '@lib/errors';
import { AuthService } from '@services/AuthService';
import { getUser } from '@middlewares/auth.middleware';
import type { ValidatedHandler } from '@middlewares/validate.body.middleware'
import type { UserResponse } from '@dto/User';

const userService = new UserService();
const authService = new AuthService();

const ACCESS_TOKEN_MAX_AGE = 15 * 60;           // 15 minutes (seconds)
const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60; // 7 days (seconds)

export function getCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get('Cookie') ?? '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key?.trim() === name) return rest.join('=').trim();
  }
  return undefined;
}

export function setHeader(accessToken: string | null, refreshToken: string | null, accessTokkenMaxAge: number, refreshTokenMaxAge: number): Headers {
  const headers = new Headers({ 'Content-Type': 'application/json' });

  headers.append('Set-Cookie', `accessToken=${accessToken}; HttpOnly; SameSite=Strict; Max-Age=${accessTokkenMaxAge}; Path=/`);
  headers.append('Set-Cookie', `refreshToken=${refreshToken}; HttpOnly; SameSite=Strict; Max-Age=${refreshTokenMaxAge}; Path=/`);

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
        const headers = setHeader(accessToken, refreshToken, ACCESS_TOKEN_MAX_AGE, REFRESH_TOKEN_MAX_AGE);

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

        authService.sendActivationEmail(user.id, user.email).catch(console.error);

        return new Response(
          JSON.stringify({ message: 'Account created. Check your email to activate.' }),
          { status: 200 }
        )
        // const accessToken = authService.createAccessToken(user.id);
        // const refreshToken = await authService.createRefreshToken(user.id);
        // const headers = setHeader(accessToken, refreshToken, ACCESS_TOKEN_MAX_AGE, REFRESH_TOKEN_MAX_AGE);


        // return new Response(
        //   JSON.stringify({ id: user.id, email: user.email, name: user.name }),
        //   { status: 201, headers }
        // );
      } catch (err) {
        return handleError(err);
      }
    }

  static activate = async (_req: Request, _params: Record<string, string>): Promise<Response> => {
    try {
      const  token  = _params.query
      if (!token) throw new BadRequestError('Token not found');

      const user = await prisma.user.findFirst({
        where: {
          verificationToken: token,
          emailVerified: false
        }
      })

      if (!user) throw new NotFoundError('User');

      if (user.activationExpiresAt && user.activationExpiresAt < new Date())
        throw new BadRequestError('Token expired. Request a new verification email.');

      await prisma.user.update({
        where: { id: user.id },
        data: {
          emailVerified: true,
          verificationToken: null,
          verificationExpiresAt: null
        }
      })

      return new Response(
        JSON.stringify({ message: 'Email verified successfully. You can now log in.' }),
        { status: 201 }
      );
    } catch (err) {
      return handleError(err);
    }

  }

  static resend: ValidatedHandler<ResetBody>= async (_req: Request, _params: Record<string, string>, body): Promise<Response> => {
    try {
      const email  = body.email;
      if (!email) throw new BadRequestError('No Email sent');

      const user = await prisma.user.findFirst({ where: { email, emailVerified: false } })
      if (!user) throw new NotFoundError('User not found');

      await authService.sendActivationEmail(user.id, user.email)

      return new Response(
        JSON.stringify({ message: 'If that email exists, a verification link has been sent.' }),
        { status: 200 }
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

      const headers = setHeader(null, null, 0, 0);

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
      if (!stored || stored.revoked || stored.expiresAt < new Date())
        throw new AuthenticationError('Refresh token invalid or expired');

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

  static forgot: ValidatedHandler<ResetBody> = async (_req: Request, _params: Record<string, string>, body): Promise<Response> => {
    try {
      const email = body.email;
      if (!email) throw new BadRequestError('No Email sent');
      await authService.requestPasswordReset(email);

      return new Response(
        JSON.stringify({ message: 'If that email is registered, a reset link has been sent.' }),
        { status: 200 }
      );

    } catch (err) {
      return handleError(err);
    }
  }

    static reset: ValidatedHandler<ResetBody> = async (_req: Request, _params: Record<string, string>, body): Promise<Response> => {
    try {
      const email = body.email;
      if (!email) throw new BadRequestError('No Email sent');
      await authService.requestPasswordReset(email);

      return new Response(
        JSON.stringify({ message: 'If that email is registered, a reset link has been sent.' }),
        { status: 200 }
      );

    } catch (err) {
      return handleError(err);
    }
  }

  // router.post('/reset-password', async (req, res, next) => {
  //   try {
  //     const { token, password } = req.body

  //     if (!password || password.length < 8) {
  //       return res.status(400).json({ error: 'Password must be at least 8 characters' })
  //     }

  //     await resetPassword(token, password)
  //     res.json({ message: 'Password reset successfully. You can now log in.' })
  //   } catch (err) {
  //     next(err)
  //   }
  // })


}

export default AuthHandler;
