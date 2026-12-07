import bcrypt from 'bcrypt';
import { env } from '../config/env';
import { UnitModel } from '../modules/units/unit.model';
import { UserModel } from '../modules/users/user.model';

const DEFAULT_UNITS = [
  { name: 'Piece', symbol: 'pcs' },
  { name: 'Kilogram', symbol: 'kg' },
  { name: 'Gram', symbol: 'g' },
  { name: 'Litre', symbol: 'L' },
  { name: 'Millilitre', symbol: 'ml' },
  { name: 'Packet', symbol: 'pkt' },
  { name: 'Box', symbol: 'box' },
];

export async function bootstrapDatabase(): Promise<void> {
  const existingAdmin = await UserModel.findOne({ role: 'admin' }).lean();
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 12);
    const existingEmail = await UserModel.findOne({ email: env.ADMIN_EMAIL });
    if (existingEmail) {
      existingEmail.fullName = env.ADMIN_NAME;
      existingEmail.passwordHash = passwordHash;
      existingEmail.role = 'admin';
      existingEmail.status = 'active';
      await existingEmail.save();
    } else {
      await UserModel.create({
        fullName: env.ADMIN_NAME,
        email: env.ADMIN_EMAIL,
        passwordHash,
        role: 'admin',
        status: 'active',
      });
    }
  }

  const unitCount = await UnitModel.countDocuments();
  if (unitCount === 0) {
    await UnitModel.insertMany(
      DEFAULT_UNITS.map((u) => ({ name: u.name, symbol: u.symbol, status: 'active' })),
    );
  }
}
