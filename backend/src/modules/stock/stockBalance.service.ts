import mongoose from 'mongoose';
import { AppError } from '../../utils/AppError';
import { fromDecimal, toDecimal128 } from '../../utils/decimal';
import { StockBalanceModel } from './stockBalance.model';

type DbSession = mongoose.ClientSession;

export async function getUnitBalance(
  productId: string | mongoose.Types.ObjectId,
  primaryUnitId: string | mongoose.Types.ObjectId,
  unitId: string | mongoose.Types.ObjectId,
  session?: DbSession,
): Promise<number> {
  const query = StockBalanceModel.findOne({ productId });
  if (session) query.session(session);
  const balance = await query.lean();
  if (!balance) return 0;

  if (primaryUnitId.toString() === unitId.toString()) {
    return fromDecimal(balance.quantity);
  }

  const additional = balance.additionalBalances?.find(
    (entry) => entry.unitId.toString() === unitId.toString(),
  );
  return additional ? fromDecimal(additional.quantity) : 0;
}

export async function increaseUnitBalance(
  productId: string | mongoose.Types.ObjectId,
  primaryUnitId: string | mongoose.Types.ObjectId,
  unitId: string | mongoose.Types.ObjectId,
  quantity: number,
  session: DbSession,
) {
  if (primaryUnitId.toString() === unitId.toString()) {
    return StockBalanceModel.findOneAndUpdate(
      { productId },
      { $inc: { quantity: toDecimal128(quantity) } },
      { upsert: true, new: true, session },
    );
  }

  await StockBalanceModel.updateOne(
    { productId },
    { $setOnInsert: { quantity: toDecimal128(0) } },
    { upsert: true, session },
  );

  const existing = await StockBalanceModel.findOneAndUpdate(
    { productId, 'additionalBalances.unitId': unitId },
    { $inc: { 'additionalBalances.$.quantity': toDecimal128(quantity) } },
    { new: true, session },
  );
  if (existing) return existing;

  const added = await StockBalanceModel.findOneAndUpdate(
    { productId, 'additionalBalances.unitId': { $ne: unitId } },
    {
      $push: {
        additionalBalances: { unitId, quantity: toDecimal128(quantity) },
      },
    },
    { new: true, session },
  );
  if (!added) {
    throw new AppError(409, 'Stock balance changed concurrently; retry the operation', 'STOCK_CONFLICT');
  }
  return added;
}

export async function decreaseUnitBalance(
  productId: string | mongoose.Types.ObjectId,
  primaryUnitId: string | mongoose.Types.ObjectId,
  unitId: string | mongoose.Types.ObjectId,
  quantity: number,
  session: DbSession,
) {
  const filter =
    primaryUnitId.toString() === unitId.toString()
      ? { productId, quantity: { $gte: toDecimal128(quantity) } }
      : {
          productId,
          additionalBalances: {
            $elemMatch: { unitId, quantity: { $gte: toDecimal128(quantity) } },
          },
        };
  const update =
    primaryUnitId.toString() === unitId.toString()
      ? { $inc: { quantity: toDecimal128(-quantity) } }
      : { $inc: { 'additionalBalances.$.quantity': toDecimal128(-quantity) } };

  const updated = await StockBalanceModel.findOneAndUpdate(filter, update, {
    new: true,
    session,
  });
  if (!updated) throw new AppError(400, 'Insufficient stock', 'INSUFFICIENT_STOCK');
  return updated;
}
