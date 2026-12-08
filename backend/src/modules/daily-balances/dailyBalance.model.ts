import mongoose, { Document, Schema } from 'mongoose';

export type DailyBalanceStatus = 'open' | 'closed';

export interface IDailyBalance extends Document {
  date: string;
  openingBalance: number;
  totalSell: number;
  closingBalance: number;
  cashTaken: number;
  takenBy: string;
  takenReason: string;
  remainingCash: number;
  notes: string;
  status: DailyBalanceStatus;
  recordedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const dailyBalanceSchema = new Schema<IDailyBalance>(
  {
    date: { type: String, required: true, unique: true, trim: true, index: true },
    openingBalance: { type: Number, required: true, min: 0, default: 0 },
    totalSell: { type: Number, required: true, min: 0, default: 0 },
    closingBalance: { type: Number, required: true, min: 0, default: 0 },
    cashTaken: { type: Number, required: true, min: 0, default: 0 },
    takenBy: { type: String, default: '', trim: true },
    takenReason: { type: String, default: '', trim: true },
    remainingCash: { type: Number, required: true, min: 0, default: 0 },
    notes: { type: String, default: '', trim: true },
    status: { type: String, enum: ['open', 'closed'], default: 'open', index: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true },
);

dailyBalanceSchema.index({ date: -1, createdAt: -1 });

export const DailyBalanceModel = mongoose.model<IDailyBalance>(
  'DailyBalance',
  dailyBalanceSchema,
  'dailyBalances',
);