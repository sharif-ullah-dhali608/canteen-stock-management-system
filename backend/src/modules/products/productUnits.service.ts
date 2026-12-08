import mongoose from 'mongoose';
import { AppError } from '../../utils/AppError';
import { StockBalanceModel } from '../stock/stockBalance.model';

interface ProductUnits {
  _id: mongoose.Types.ObjectId;
  unitId: mongoose.Types.ObjectId;
  additionalUnitIds?: mongoose.Types.ObjectId[];
}

export async function assertProductUnitAllowed(
  product: ProductUnits,
  unitId: string,
): Promise<void> {
  const allowedIds = [
    product.unitId.toString(),
    ...(product.additionalUnitIds ?? []).map((id) => id.toString()),
  ];
  if (allowedIds.includes(unitId)) return;

  const existingBalance = await StockBalanceModel.exists({
    productId: product._id,
    'additionalBalances.unitId': unitId,
  });
  if (existingBalance) return;

  throw new AppError(400, 'This unit is not enabled for the selected product', 'UNIT_NOT_ALLOWED');
}
