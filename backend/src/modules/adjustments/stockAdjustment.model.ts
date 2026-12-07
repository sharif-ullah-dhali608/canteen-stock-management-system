import mongoose, { Document, Schema } from 'mongoose';
import { fromDecimal } from '../../utils/decimal';

export type AdjustmentStatus = 'pending' | 'approved' | 'rejected';

export interface IStockAdjustment extends Document {
  productId: mongoose.Types.ObjectId;
  currentQuantity: number;
  requestedQuantity: number;
  difference: number;
  reason: string;
  notes: string;
  status: AdjustmentStatus;
  requestedBy: mongoose.Types.ObjectId;
  reviewedBy?: mongoose.Types.ObjectId | null;
  reviewedAt?: Date | null;
  reviewNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const stockAdjustmentSchema = new Schema<IStockAdjustment>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    currentQuantity: { type: Schema.Types.Decimal128 as unknown as NumberConstructor, required: true, get: fromDecimal },
    requestedQuantity: { type: Schema.Types.Decimal128 as unknown as NumberConstructor, required: true, get: fromDecimal },
    difference: { type: Schema.Types.Decimal128 as unknown as NumberConstructor, required: true, get: fromDecimal },
    reason: { type: String, required: true, trim: true },
    notes: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      required: true,
      index: true,
    },
    requestedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNotes: { type: String, default: '' },
  },
  {
    timestamps: true,
    toJSON: { getters: true },
    toObject: { getters: true },
  },
);

stockAdjustmentSchema.index({ status: 1, createdAt: -1 });

export const StockAdjustmentModel = mongoose.model<IStockAdjustment>(
  'StockAdjustment',
  stockAdjustmentSchema,
  'stockAdjustments',
);
