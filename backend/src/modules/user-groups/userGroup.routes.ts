import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { requireRoles } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import * as userGroupService from './userGroup.service';
import {
  copyGroupPermissionsSchema,
  createUserGroupSchema,
  updateGroupPermissionsSchema,
} from './userGroup.validation';

const router = Router();
router.use(authenticate, requireRoles('admin'));

router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const groups = await userGroupService.listUserGroups(search);
    sendSuccess(res, groups, 'User groups fetched successfully');
  }),
);

router.post(
  '/',
  validate(createUserGroupSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const group = await userGroupService.createUserGroup(
      req.body.name,
      req.user!.id,
      req.requestId,
    );
    sendSuccess(res, group, 'User group created successfully', 201);
  }),
);

router.patch(
  '/:id/permissions',
  validate(updateGroupPermissionsSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const group = await userGroupService.updateGroupPermissions(
      String(req.params.id),
      req.body.permissions,
      req.user!.id,
      req.requestId,
    );
    sendSuccess(res, group, 'Permissions updated successfully');
  }),
);

router.post(
  '/:id/copy-permissions',
  validate(copyGroupPermissionsSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const group = await userGroupService.copyGroupPermissions(
      String(req.params.id),
      req.body.sourceGroupId,
      req.user!.id,
      req.requestId,
    );
    sendSuccess(res, group, 'Permissions copied successfully');
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    await userGroupService.deleteUserGroup(String(req.params.id), req.user!.id, req.requestId);
    sendSuccess(res, null, 'User group deleted successfully');
  }),
);

export default router;
