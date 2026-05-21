import { UserHandler } from 'handlers/UserHandler';
import { router } from './router';
import { withAuth } from '@middlewares/auth.middleware';
import { withBody } from '@middlewares/validate.body.middleware';
import authSchema from '@shared/validations/auth.schema';

router.get("/api/users", withAuth(UserHandler.getUsers));
router.get("/api/user/:id", withAuth(UserHandler.getUser));
router.post("/api/user", withAuth(UserHandler.createUser));
router.put("/api/user/:id", withAuth(withBody(authSchema.update, UserHandler.updateUser)));
router.delete("/api/user/:id", withAuth(UserHandler.deleteUser));