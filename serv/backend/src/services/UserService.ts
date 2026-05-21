import type { UpdateBody } from '@shared/validations/auth.schema';
import type { User } from '../../prisma/generated/client';
import { prisma } from '../lib/prisma';
import type { CreateUserDto, UpdateUserDto, UserResponse } from '@dto/User';

const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  emailVerified: true,
  createdAt: true,
} as const;

export class UserService {
  getUsers = (): Promise<UserResponse[]> =>
    prisma.user.findMany({ select: USER_SELECT });

  getUser = (id: string): Promise<UserResponse | null> =>
    prisma.user.findUnique({ where: { id }, select: USER_SELECT });

  getUserByMail = (email: string): Promise<User | null> =>
    prisma.user.findUnique({ where: { email }});

  addUser = async ({ password, ...data }: CreateUserDto): Promise<UserResponse> => {
    const passwordHash = await Bun.password.hash(password);
    return prisma.user.create({
      data: { ...data, passwordHash },
      select: USER_SELECT,
    });
  };

updateUser = async (id: string, { username, password, email }: UpdateBody): Promise<UserResponse> => {
  const data: UpdateUserDto = { };
  if (username !== undefined) data.name = username;
  if (email !== undefined) data.email = email;
  if (password !== undefined) data.passwordHash = await Bun.password.hash(password);
  return prisma.user.update({ where: { id }, data, select: USER_SELECT });
};


  deleteUser = (id: string): Promise<UserResponse> =>
    prisma.user.delete({ where: { id }, select: USER_SELECT });
}
