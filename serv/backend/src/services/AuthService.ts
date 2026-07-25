import { prisma } from '@lib/prisma';
import jwt from 'jsonwebtoken';
import authConfig from '@lib/auth.config';
import nodemailer from "nodemailer";
import { randomBytes } from 'crypto';
import { BadRequestError, NotFoundError } from '@lib/errors';

const ACCESS_TOKEN_MAX_AGE = 15 * 60;           // 15 minutes (seconds)
const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60; // 7 days (seconds)

const transporter = nodemailer.createTransport({
    host: Bun.env.SMTP_HOST,
    port: 587,
    auth: { user: Bun.env.SMTP_USER, pass: Bun.env.SMTP_PASS }
})

class AuthService {

    createAccessToken = (userId: string): string => {
        return jwt.sign(
            { userId },
            authConfig.secret,
            { expiresIn: ACCESS_TOKEN_MAX_AGE }
        );
    }

    createRefreshToken = async (userId: string): Promise<string> => {
        const token = jwt.sign(
            { userId, jti: randomBytes(16).toString('hex') },
            authConfig.refresh_secret,
            { expiresIn: REFRESH_TOKEN_MAX_AGE }
        );

        await prisma.refreshToken.create({
            data: {
                token,
                userId,
                expiresAt: new Date(Date.now() + REFRESH_TOKEN_MAX_AGE * 1000),
            },
        });

        return token;

    }

    sendActivationEmail = async (userId: string, email: string): Promise<void> => {
        const user = await prisma.user.findUnique({ where: { email } })
        // Don't reveal whether the email exists
        if (!user) return

        const token = randomBytes(32).toString('hex')
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
        const activationUrl = `${Bun.env.APP_URL}/verify-email?token=${token}`

        await prisma.user.update({
            where: { id: userId },
            data: {
                activationTokenHash: token,
                activationExpiresAt: expiresAt
            }
        })

        await transporter.sendMail({
            from: `"Music-Room" <${Bun.env.SMTP_FROM}>`,
            to: email,
            subject: 'Verify your email address',
            html: `
      <h2>Verify your email</h2>
      <p>Click the link below to verify your email address. This link expires in 24 hours.</p>
      <a href="${activationUrl}" style="...">Verify Email</a>
      <p>If you didn't create an account, you can safely ignore this email.</p>
    `
        })

    }

    requestPasswordReset = async (email: string): Promise<void> => {
        const user = await prisma.user.findUnique({ where: { email } })

        // Don't reveal whether the email exists
        if (!user) return

        const token = randomBytes(32).toString('hex')
        const expiresAt = new Date(Date.now() + 60 * 1000) // 10 minutes

        await prisma.user.update({
            where: { id: user.id },
            data: { resetTokenHash: token, resetTokenExpiresAt: expiresAt }
        })   

        const resetUrl = `${Bun.env.APP_URL}/reset-password?token=${token}`

        await transporter.sendMail({
            from: `"Music-Room" <${Bun.env.SMTP_FROM}>`,
            to: email,
            subject: 'Reset your password',
            html: `
      <h2>Password Reset Request</h2>
      <p>Click the link below to reset your password. This link expires in 10 minutes.</p>
      <a href="${resetUrl}">Reset Password</a>
      <p>If you didn't request this, ignore this email. Your password won't change.</p>
    `
        })
    }

    resetPassword = async (token: string, newPassword: string) => {
      const user = await prisma.user.findFirst({
        where: { resetTokenHash: token }
      })

      if (!user) {
        throw new NotFoundError('Reset token')
      }

      if (!user.resetTokenExpiresAt || user.resetTokenExpiresAt < new Date()) {
        throw new BadRequestError('Reset token has expired')
      }

      const passwordHash = await Bun.password.hash(newPassword);

      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: passwordHash,
          resetTokenHash: null,
          resetTokenExpiresAt: null
        }
      })
    }



}

export default AuthService


