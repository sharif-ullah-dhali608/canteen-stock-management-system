import mongoose, { Document, Schema } from 'mongoose';
import { fromDecimal } from '../../utils/decimal';

export interface IStockCountItem extends Document {
  stockCountId: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  systemQuantity: number;
  physicalQuantity: number;
  difference: number;
  notes: string;
}

const stockCountItemSchema = new Schema<IStockCountItem>(
  {
    stockCountId: {
      type: Schema.Types.ObjectId,
      ref: 'StockCount',
      required: true,
      index: true,
    },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    systemQuantity: { type: Schema.Types.Decimal128 as unknown as NumberConstructor, required: true, get: fromDecimal },
    physicalQuantity: { type: Schema.Types.Decimal128 as unknown as NumberConstructor, required: true, get: fromDecimal },
    difference: { type: Schema.Types.Decimal128 as unknown as NumberConstructor, required: true, get: fromDecimal },
    notes: { type: String, default: '', trim: true },
  },
  {
    toJSON: { getters: true },
    toObject: { getters: true },
  },
);

stockCountItemSchema.index({ stockCountId: 1, productId: 1 }, { unique: true });

export const StockCountItemModel = mongoose.model<IStockCountItem>(
  'StockCountItem',
  stockCountItemSchema,
  'stockCountItems',
);
