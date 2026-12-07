import { Request, Response } from 'express';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import * as stockService from './stock.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { items, pagination } = await stockService.listStock(req.query as Record<string, unknown>);
  sendPaginated(res, items, pagination);
});

export const getByProduct = asyncHandler(async (req: Request, res: Response) => {
  const stock = await stockService.getStockByProduct(String(req.params.productId));
  sendSuccess(res, stock, 'Stock balance fetched successfully');
});

export const stockIn = asyncHandler(async (req: Request, res: Response) => {
  const result = await stockService.recordStockIn(req.body, req.user!.id, req.requestId);
  sendSuccess(res, result, 'Stock-in recorded successfully', 201);
});

export const stockOut = asyncHandler(async (req: Request, res: Response) => {
  const result = await stockService.recordStockOut(req.body, req.user!.id, req.requestId);
  sendSuccess(res, result, 'Stock-out recorded successfully', 201);
});

export const movements = asyncHandler(async (req: Request, res: Response) => {
  const { movements: items, pagination } = await stockService.listMovements(
    req.query as Record<string, unknown>,
  );
  sendPaginated(res, items, pagination);
});

export const lowStock = asyncHandler(async (_req: Request, res: Response) => {
  const items = await stockService.listLowStockProducts();
  sendSuccess(res, items, 'Low-stock products fetched successfully');
});

export const outOfStock = asyncHandler(async (_req: Request, res: Response) => {
  const items = await stockService.listOutOfStockProducts();
  sendSuccess(res, items, 'Out-of-stock products fetched successfully');
});
