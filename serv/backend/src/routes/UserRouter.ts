import { UserHandler } from 'handlers/UserHandler';
import { router } from './router';
import { withAuth } from '@middlewares/auth.middleware';

router.get("/api/users", withAuth(UserHandler.getUsers));
router.get("/api/users/:id", withAuth(UserHandler.getUser));
router.post("/api/users", withAuth(UserHandler.createUser));
router.put("/api/users/:id", withAuth(UserHandler.updateUser));
router.delete("/api/users/:id", withAuth(UserHandler.deleteUser));