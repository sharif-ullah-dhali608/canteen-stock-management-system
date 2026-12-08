import mongoose, { Document, Schema } from 'mongoose';

export interface IExpense extends Document {
  title: string;
  categoryId: mongoose.Types.ObjectId;
  amount: number;
  referenceNo: string;
  note: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const expenseSchema = new Schema<IExpense>(
  {
    title: { type: String, required: true, trim: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'ExpenseCategory', required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    referenceNo: { type: String, required: true, unique: true, trim: true },
    note: { type: String, default: '', trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

expenseSchema.index({ createdAt: -1 });
expenseSchema.index({ categoryId: 1, createdAt: -1 });

export const ExpenseModel = mongoose.model<IExpense>('Expense', expenseSchema, 'expenses');
