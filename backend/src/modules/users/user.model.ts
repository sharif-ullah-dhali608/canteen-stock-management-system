import mongoose, { Document, Schema } from 'mongoose';
import { USER_ROLES, UserRole } from '../../types/api.types';

export interface IUser extends Document {
  fullName: string;
  email: string;
  profileImage: string;
  passwordHash: string;
  role: UserRole;
  status: 'active' | 'inactive';
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    profileImage: { type: String, default: '' },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, default: 'cashier', required: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', required: true },
    resetTokenHash: { type: String, default: null, select: false },
    resetTokenExpiresAt: { type: Date, default: null, select: false },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.passwordHash;
        delete ret.resetTokenHash;
        delete ret.resetTokenExpiresAt;
        return ret;
      },
    },
  },
);

userSchema.index({ role: 1, status: 1 });

export const UserModel = mongoose.model<IUser>('User', userSchema, 'users');
