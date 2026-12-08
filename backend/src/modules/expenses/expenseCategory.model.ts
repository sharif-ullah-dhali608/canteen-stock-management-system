import mongoose, { Document, Schema } from 'mongoose';

export interface IExpenseCategory extends Document {
  name: string;
  description: string;
  status: 'active' | 'archived';
  createdAt: Date;
  updatedAt: Date;
}

const expenseCategorySchema = new Schema<IExpenseCategory>(
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, default: '', trim: true },
    status: { type: String, enum: ['active', 'archived'], default: 'active', required: true },
  },
  { timestamps: true },
);

expenseCategorySchema.index({ status: 1 });

export const ExpenseCategoryModel = mongoose.model<IExpenseCategory>(
  'ExpenseCategory',
  expenseCategorySchema,
  'expenseCategories',
);
