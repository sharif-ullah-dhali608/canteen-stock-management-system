import { bootstrapDatabase } from './bootstrap';
import { connectDatabase, disconnectDatabase } from './connection';
import { CategoryModel } from '../modules/categories/category.model';
import { ProductModel } from '../modules/products/product.model';
import { StockBalanceModel } from '../modules/stock/stockBalance.model';
import { StockMovementModel } from '../modules/stock/stockMovement.model';
import { SupplierModel } from '../modules/suppliers/supplier.model';
import { UnitModel } from '../modules/units/unit.model';
import { UserModel } from '../modules/users/user.model';
import { toDecimal128 } from '../utils/decimal';

const DEFAULT_CATEGORIES = [
  { name: 'Grocery', description: 'Staple grocery and dry food items' },
  { name: 'Beverage', description: 'Drinks, water, tea, coffee, and juices' },
  { name: 'Snacks', description: 'Packaged snacks, biscuits, and chips' },
  { name: 'Dairy', description: 'Milk, yogurt, butter, and cheese' },
  { name: 'Frozen Food', description: 'Frozen meals and meats' },
  { name: 'Stationery', description: 'Canteen supplies and disposables' },
];

async function seed() {
  await connectDatabase();
  await bootstrapDatabase();

  const admin = await UserModel.findOne({ role: 'admin' }).lean();
  if (!admin) throw new Error('Admin user not found after bootstrap');

  for (const cat of DEFAULT_CATEGORIES) {
    await CategoryModel.updateOne({ name: cat.name }, { $setOnInsert: cat }, { upsert: true });
  }

  const [grocery, kgUnit, pcsUnit] = await Promise.all([
    CategoryModel.findOne({ name: 'Grocery' }).lean(),
    UnitModel.findOne({ symbol: 'kg' }).lean(),
    UnitModel.findOne({ symbol: 'pcs' }).lean(),
  ]);

  if (grocery && kgUnit && pcsUnit) {
    const existingRice = await ProductModel.findOne({ sku: 'PRD-001' }).lean();
    if (!existingRice) {
      const rice = await ProductModel.create({
        sku: 'PRD-001',
        name: 'Premium Rice',
        description: 'Standard canteen basmati rice',
        categoryId: grocery._id,
        unitId: kgUnit._id,
        purchasePrice: 65,
        minimumStock: 10,
        reorderQuantity: 25,
        status: 'active',
      });
      await StockBalanceModel.create({
        productId: rice._id,
        quantity: toDecimal128(50),
      });
      await StockMovementModel.create({
        productId: rice._id,
        movementType: 'opening_stock',
        quantity: toDecimal128(50),
        referenceType: 'seed',
        reason: 'Opening stock',
        createdBy: admin._id,
      });
    }
  }

  const existingSup = await SupplierModel.findOne({ name: 'ABC Suppliers' }).lean();
  if (!existingSup) {
    await SupplierModel.create({
      name: 'ABC Suppliers',
      contactPerson: 'Rahim Uddin',
      phone: '01700000000',
      email: 'supplier@example.com',
      address: 'Dhaka',
      status: 'active',
    });
  }

  console.log('Database seeded successfully.');
  await disconnectDatabase();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
