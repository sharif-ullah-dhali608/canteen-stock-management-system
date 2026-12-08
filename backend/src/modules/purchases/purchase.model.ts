import mongoose, { Document, Schema } from 'mongoose';
import { fromDecimal } from '../../utils/decimal';

export type PurchaseStatus = 'draft' | 'submitted' | 'approved' | 'received' | 'cancelled';

export interface IPurchaseItem {
  productId: mongoose.Types.ObjectId;
  unitId?: mongoose.Types.ObjectId | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface IPurchase extends Document {
  purchaseNumber: string;
  supplierId: mongoose.Types.ObjectId;
  status: PurchaseStatus;
  items: IPurchaseItem[];
  subtotal: number;
  discount: number;
  additionalCost: number;
  totalAmount: number;
  notes: string;
  createdBy: mongoose.Types.ObjectId;
  submittedBy?: mongoose.Types.ObjectId | null;
  submittedAt?: Date | null;
  approvedBy?: mongoose.Types.ObjectId | null;
  approvedAt?: Date | null;
  receivedBy?: mongoose.Types.ObjectId | null;
  receivedAt?: Date | null;
  cancelledBy?: mongoose.Types.ObjectId | null;
  cancelledAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const purchaseItemSchema = new Schema<IPurchaseItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit', default: null },
    quantity: { type: Schema.Types.Decimal128 as unknown as NumberConstructor, required: true, get: fromDecimal },
    unitPrice: { type: Number, required: true, min: 0 },
    subtotal: { type: Number, required: true, min: 0 },
  },
  { _id: false, toJSON: { getters: true }, toObject: { getters: true } },
);

const purchaseSchema = new Schema<IPurchase>(
  {
    purchaseNumber: { type: String, required: true, unique: true, trim: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    status: {
      type: String,
      enum: ['draft', 'submitted', 'approved', 'received', 'cancelled'],
      default: 'draft',
      required: true,
      index: true,
    },
    items: { type: [purchaseItemSchema], required: true, default: [] },
    subtotal: { type: Number, required: true, min: 0, default: 0 },
    discount: { type: Number, required: true, min: 0, default: 0 },
    additionalCost: { type: Number, required: true, min: 0, default: 0 },
    totalAmount: { type: Number, required: true, min: 0, default: 0 },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    submittedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    submittedAt: { type: Date, default: null },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    receivedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    receivedAt: { type: Date, default: null },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    cancelledAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: { getters: true },
    toObject: { getters: true },
  },
);

purchaseSchema.index({ createdAt: -1 });
purchaseSchema.index({ supplierId: 1, createdAt: -1 });

export const PurchaseModel = mongoose.model<IPurchase>('Purchase', purchaseSchema, 'purchases');
