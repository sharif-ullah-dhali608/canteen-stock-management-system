import mongoose, { Document, Schema } from 'mongoose';
import { fromDecimal } from '../../utils/decimal';

export const MOVEMENT_TYPES = [
  'opening_stock',
  'purchase_in',
  'stock_in',
  'stock_out',
  'adjustment_in',
  'adjustment_out',
  'damaged_out',
  'expired_out',
] as const;

export type MovementType = (typeof MOVEMENT_TYPES)[number];

export interface IStockMovement extends Document {
  productId: mongoose.Types.ObjectId;
  unitId?: mongoose.Types.ObjectId | null;
  movementType: MovementType;
  quantity: number;
  referenceType: string;
  referenceId?: mongoose.Types.ObjectId | null;
  reason: string;
  notes: string;
  imageUrl?: string;
  idempotencyKey?: string | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
}

const stockMovementSchema = new Schema<IStockMovement>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit', default: null },
    movementType: { type: String, enum: MOVEMENT_TYPES, required: true, index: true },
    quantity: { type: Schema.Types.Decimal128 as unknown as NumberConstructor, required: true, get: fromDecimal },
    referenceType: { type: String, required: true, trim: true },
    referenceId: { type: Schema.Types.ObjectId, default: null },
    reason: { type: String, required: true, trim: true },
    notes: { type: String, default: '', trim: true },
    imageUrl: { type: String, default: '' },
    idempotencyKey: { type: String, default: undefined },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { getters: true },
    toObject: { getters: true },
  },
);

stockMovementSchema.index({ productId: 1, createdAt: -1 });
stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

// Enforce immutability of stock movement ledger
const immutableError = () => new Error('Stock movements are immutable and cannot be modified or deleted');
stockMovementSchema.pre('updateOne', function () {
  throw immutableError();
});
stockMovementSchema.pre('updateMany', function () {
  throw immutableError();
});
stockMovementSchema.pre('findOneAndUpdate', function () {
  throw immutableError();
});
stockMovementSchema.pre('deleteOne', function () {
  throw immutableError();
});
stockMovementSchema.pre('deleteMany', function () {
  throw immutableError();
});
stockMovementSchema.pre('findOneAndDelete', function () {
  throw immutableError();
});

export const StockMovementModel = mongoose.model<IStockMovement>(
  'StockMovement',
  stockMovementSchema,
  'stockMovements',
);
