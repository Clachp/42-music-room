import AuthHandler from 'handlers/AuthHandler';
import { router } from './router';
import { withAuth } from '@middlewares/auth.middleware';

router.post("/api/signup", AuthHandler.register);
router.post("/api/login", AuthHandler.login);
router.post("/api/logout", withAuth(AuthHandler.logout));
router.post("/api/refresh", withAuth(AuthHandler.refreshToken));
// router.get("/api/activate", AuthHandler.activate);