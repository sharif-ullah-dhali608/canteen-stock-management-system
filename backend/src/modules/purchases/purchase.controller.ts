import { Request, Response } from 'express';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import * as purchaseService from './purchase.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { purchases, pagination } = await purchaseService.listPurchases(
    req.query as Record<string, unknown>,
  );
  sendPaginated(res, purchases, pagination);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const purchase = await purchaseService.createPurchase(req.body, req.user!.id, req.requestId);
  sendSuccess(res, purchase, 'Purchase created successfully', 201);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const purchase = await purchaseService.getPurchaseById(String(req.params.id));
  sendSuccess(res, purchase, 'Purchase fetched successfully');
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const purchase = await purchaseService.updatePurchase(String(req.params.id), req.body);
  sendSuccess(res, purchase, 'Purchase updated successfully');
});

export const submit = asyncHandler(async (req: Request, res: Response) => {
  const purchase = await purchaseService.submitPurchase(String(req.params.id), req.user!.id, req.requestId);
  sendSuccess(res, purchase, 'Purchase submitted successfully');
});

export const receive = asyncHandler(async (req: Request, res: Response) => {
  const purchase = await purchaseService.receivePurchase(
    String(req.params.id),
    req.user!.id,
    req.requestId,
  );
  sendSuccess(res, purchase, 'Purchase received and stock updated successfully');
});

export const cancel = asyncHandler(async (req: Request, res: Response) => {
  const purchase = await purchaseService.cancelPurchase(String(req.params.id), req.user!.id, req.requestId);
  sendSuccess(res, purchase, 'Purchase cancelled successfully');
});
