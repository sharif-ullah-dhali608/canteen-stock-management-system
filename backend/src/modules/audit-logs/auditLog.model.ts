import mongoose, { Document, Schema } from 'mongoose';

export interface IAuditLog extends Document {
  userId?: mongoose.Types.ObjectId | null;
  action: string;
  entityType: string;
  entityId?: mongoose.Types.ObjectId | string | null;
  oldData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  requestReference?: string;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    action: { type: String, required: true, index: true },
    entityType: { type: String, required: true, index: true },
    entityId: { type: Schema.Types.Mixed, default: null },
    oldData: { type: Schema.Types.Mixed, default: {} },
    newData: { type: Schema.Types.Mixed, default: {} },
    requestReference: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

auditLogSchema.index({ createdAt: -1 });

// Enforce append-only behavior
const appendOnlyError = () => new Error('Audit logs are append-only and cannot be modified or deleted');
auditLogSchema.pre('updateOne', function () {
  throw appendOnlyError();
});
auditLogSchema.pre('updateMany', function () {
  throw appendOnlyError();
});
auditLogSchema.pre('findOneAndUpdate', function () {
  throw appendOnlyError();
});
auditLogSchema.pre('deleteOne', function () {
  throw appendOnlyError();
});
auditLogSchema.pre('deleteMany', function () {
  throw appendOnlyError();
});
auditLogSchema.pre('findOneAndDelete', function () {
  throw appendOnlyError();
});

export const AuditLogModel = mongoose.model<IAuditLog>('AuditLog', auditLogSchema, 'auditLogs');
