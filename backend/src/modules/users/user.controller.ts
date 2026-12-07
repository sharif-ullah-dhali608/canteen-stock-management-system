import { Request, Response } from 'express';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import * as userService from './user.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { users, pagination } = await userService.listUsers(req.query as Record<string, unknown>);
  sendPaginated(res, users, pagination);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const user = await userService.createUser(req.body, req.user!.id, req.requestId);
  sendSuccess(res, user, 'User created successfully', 201);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const user = await userService.getUserById(String(req.params.id));
  sendSuccess(res, user, 'User fetched successfully');
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const user = await userService.updateUser(String(req.params.id), req.body, req.user!.id, req.requestId);
  sendSuccess(res, user, 'User updated successfully');
});

export const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const user = await userService.updateUserStatus(
    String(req.params.id),
    req.body.status,
    req.user!.id,
    req.requestId,
  );
  sendSuccess(res, user, 'User status updated successfully');
});

export const updateRole = asyncHandler(async (req: Request, res: Response) => {
  const user = await userService.updateUserRole(
    String(req.params.id),
    req.body.role,
    req.user!.id,
    req.requestId,
  );
  sendSuccess(res, user, 'User role updated successfully');
});
