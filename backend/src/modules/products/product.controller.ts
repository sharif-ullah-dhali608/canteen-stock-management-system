import { Request, Response } from 'express';
import { sendPaginated, sendSuccess } from '../../utils/apiResponse';
import { asyncHandler } from '../../utils/asyncHandler';
import * as productService from './product.service';

export const list = asyncHandler(async (req: Request, res: Response) => {
  const { products, pagination } = await productService.listProducts(
    req.query as Record<string, unknown>,
  );
  sendPaginated(res, products, pagination);
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const product = await productService.createProduct(req.body, req.user!.id, req.requestId);
  sendSuccess(res, product, 'Product created successfully', 201);
});

export const getById = asyncHandler(async (req: Request, res: Response) => {
  const product = await productService.getProductById(String(req.params.id));
  sendSuccess(res, product, 'Product fetched successfully');
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const product = await productService.updateProduct(
    String(req.params.id),
    req.body,
    req.user!.id,
    req.requestId,
  );
  sendSuccess(res, product, 'Product updated successfully');
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const product = await productService.archiveProduct(String(req.params.id), req.user!.id, req.requestId);
  sendSuccess(res, product, 'Product archived successfully');
});

export const getStock = asyncHandler(async (req: Request, res: Response) => {
  const stock = await productService.getProductStock(String(req.params.id));
  sendSuccess(res, stock, 'Product stock fetched successfully');
});

export const getMovements = asyncHandler(async (req: Request, res: Response) => {
  const { movements, pagination } = await productService.getProductMovements(
    String(req.params.id),
    req.query as Record<string, unknown>,
  );
  sendPaginated(res, movements, pagination);
});
