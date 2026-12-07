import mongoose, { Document, Schema } from 'mongoose';
import { fromDecimal } from '../../utils/decimal';

export interface IStockBalance extends Document {
  productId: mongoose.Types.ObjectId;
  quantity: number;
  updatedAt: Date;
}

const stockBalanceSchema = new Schema<IStockBalance>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, unique: true },
    quantity: {
      type: Schema.Types.Decimal128 as unknown as NumberConstructor,
      required: true,
      default: 0,
      get: fromDecimal,
    },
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
