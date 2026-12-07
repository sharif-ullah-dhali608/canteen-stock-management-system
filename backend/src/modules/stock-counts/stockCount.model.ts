import mongoose, { Document, Schema } from 'mongoose';

export type StockCountStatus = 'draft' | 'submitted' | 'approved' | 'rejected';

export interface IStockCount extends Document {
  countNumber: string;
  status: StockCountStatus;
  notes: string;
  createdBy: mongoose.Types.ObjectId;
  submittedAt?: Date | null;
  reviewedBy?: mongoose.Types.ObjectId | null;
  reviewedAt?: Date | null;
  reviewNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const stockCountSchema = new Schema<IStockCount>(
  {
    countNumber: { type: String, required: true, unique: true, trim: true },
    status: {
      type: String,
      enum: ['draft', 'submitted', 'approved', 'rejected'],
      default: 'draft',
      required: true,
      index: true,
    },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    submittedAt: { type: Date, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNotes: { type: String, default: '' },
  },
  { timestamps: true },
);

stockCountSchema.index({ createdAt: -1 });

export const StockCountModel = mongoose.model<IStockCount>(
  'StockCount',
  stockCountSchema,
  'stockCounts',
);
