import { prisma } from '../lib/prisma';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import authConfig from '@lib/auth.config';

const ACCESS_TOKEN_MAX_AGE = 15 * 60;           // 15 minutes (seconds)
const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60; // 7 days (seconds)


export class AuthService {

    createAccessToken = (userId: string): string => {
        return jwt.sign(
            { userId },
            authConfig.secret,
            { expiresIn: ACCESS_TOKEN_MAX_AGE }
        );
    }

    createRefreshToken = async (userId: string): Promise<string> => {
        const token = jwt.sign(
            { userId },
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
}
