import mongoose, { Document, Schema } from 'mongoose';

export interface IProduct extends Document {
  sku: string;
  name: string;
  description: string;
  categoryId: mongoose.Types.ObjectId;
  unitId: mongoose.Types.ObjectId;
  additionalUnitIds: mongoose.Types.ObjectId[];
  purchasePrice: number;
  minimumStock: number;
  reorderQuantity: number;
  imageUrl: string;
  status: 'active' | 'inactive' | 'archived';
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    unitId: { type: Schema.Types.ObjectId, ref: 'Unit', required: true },
    additionalUnitIds: { type: [{ type: Schema.Types.ObjectId, ref: 'Unit' }], default: [] },
    purchasePrice: { type: Number, required: true, min: 0 },
    minimumStock: { type: Number, required: true, min: 0, default: 0 },
    reorderQuantity: { type: Number, required: true, min: 0, default: 0 },
    imageUrl: { type: String, default: '' },
    status: {
      type: String,
      enum: ['active', 'inactive', 'archived'],
      default: 'active',
      required: true,
    },
  },
  { timestamps: true },
);

productSchema.index({ name: 'text', sku: 'text', description: 'text' });
productSchema.index({ status: 1, categoryId: 1 });

export const ProductModel = mongoose.model<IProduct>('Product', productSchema, 'products');
