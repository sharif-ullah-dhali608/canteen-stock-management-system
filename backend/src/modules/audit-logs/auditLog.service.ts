import mongoose, { ClientSession } from 'mongoose';
import { AuditLogModel } from './auditLog.model';

export interface RecordAuditInput {
  userId?: string | mongoose.Types.ObjectId | null;
  action: string;
  entityType: string;
  entityId?: string | mongoose.Types.ObjectId | null;
  oldData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  requestReference?: string;
  session?: ClientSession;
}

export async function recordAuditLog(input: RecordAuditInput): Promise<void> {
  const doc = {
    userId: input.userId ?? null,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    oldData: input.oldData ?? {},
    newData: input.newData ?? {},
    requestReference: input.requestReference ?? '',
  };

  if (input.session) {
    await AuditLogModel.create([doc], { session: input.session });
  } else {
    await AuditLogModel.create(doc);
  }
}
