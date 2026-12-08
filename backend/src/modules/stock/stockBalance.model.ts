import mongoose, { Document, Schema } from 'mongoose';
import { fromDecimal } from '../../utils/decimal';

export interface IStockBalance extends Document {
  productId: mongoose.Types.ObjectId;
  quantity: number;
  additionalBalances: Array<{
    unitId: mongoose.Types.ObjectId;
    quantity: number;
  }>;
  updatedAt: Date;
}

const additionalBalanceSchema = new Schema(
  {
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit', required: true },
    quantity: {
      type: Schema.Types.Decimal128 as unknown as NumberConstructor,
      required: true,
      default: 0,
      get: fromDecimal,
    },
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } },
);

const stockBalanceSchema = new Schema<IStockBalance>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, unique: true },
    quantity: {
      type: Schema.Types.Decimal128 as unknown as NumberConstructor,
      required: true,
      default: 0,
      get: fromDecimal,
    },
    additionalBalances: { type: [additionalBalanceSchema], default: [] },
  },
  {
    timestamps: { createdAt: false, updatedAt: true },
    toJSON: { getters: true },
    toObject: { getters: true },
  },
);

export const StockBalanceModel = mongoose.model<IStockBalance>(
  'StockBalance',
  stockBalanceSchema,
  'stockBalances',
);
