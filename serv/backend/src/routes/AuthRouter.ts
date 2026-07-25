import AuthHandler from 'handlers/AuthHandler';
import { router } from './router';
import { withAuth } from '@middlewares/auth.middleware';
import { withBody } from '@middlewares/validate.body.middleware';
import authSchema from '@shared/validations/auth.schema';

router.post("/api/signup", withBody(authSchema.register, AuthHandler.register));
router.post("/api/login", withBody(authSchema.login, AuthHandler.login));
router.get("/api/me", withAuth(AuthHandler.me));
router.post("/api/logout", withAuth(AuthHandler.logout));
router.post("/api/refresh", withAuth(AuthHandler.refreshToken));
router.post("/api/activate", withBody(authSchema.activate, AuthHandler.activate));
router.post("/api/resend", withBody(authSchema.reset, AuthHandler.resend));
router.post("/api/forgot", withBody(authSchema.reset, AuthHandler.forgot));
router.post("/api/reset", withBody(authSchema.reset, AuthHandler.reset));