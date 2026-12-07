import mongoose, { Document, Schema } from 'mongoose';

export interface IUnit extends Document {
  name: string;
  symbol: string;
  status: 'active' | 'archived';
  createdAt: Date;
  updatedAt: Date;
}

const unitSchema = new Schema<IUnit>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    symbol: { type: String, required: true, unique: true, trim: true },
    status: { type: String, enum: ['active', 'archived'], default: 'active', required: true },
  },
  { timestamps: true },
);

unitSchema.index({ status: 1 });

export const UnitModel = mongoose.model<IUnit>('Unit', unitSchema, 'units');
