import mongoose from 'mongoose';
import { fromDecimal } from '../../utils/decimal';
import { StockMovementModel } from '../stock/stockMovement.model';
import { ExpenseModel } from './expense.model';
import { ExpenseCategoryModel } from './expenseCategory.model';

interface PopulatedProduct {
    _id: mongoose.Types.ObjectId;
    purchasePrice?: number;
}

export async function syncDailyStockPurchaseExpense(
    date: Date = new Date(),
    userId: string | mongoose.Types.ObjectId,
) {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);

    const end = new Date(date);
    end.setHours(23, 59, 59, 999);

    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const dateKey = `${y}-${m}-${d}`;
    const referenceNo = `AUTO-STK-${dateKey}`;

    // এখন purchase_in, stock_in এবং opening_stock — সবগুলোই আজকের খরচে যুক্ত হবে
    const movements = await StockMovementModel.find({
        movementType: { $in: ['purchase_in', 'stock_in', 'opening_stock'] },
        createdAt: { $gte: start, $lte: end },
    })
        .populate({
            path: 'productId',
            select: 'purchasePrice',
        })
        .lean();

    if (movements.length === 0) {
        await ExpenseModel.deleteOne({ referenceNo });
        return;
    }

    const totalCost = movements.reduce((sum, mv) => {
        const qty = fromDecimal(mv.quantity);
        const product = mv.productId as unknown as PopulatedProduct | null;
        const unitPrice = Number(product?.purchasePrice ?? 0);

        return sum + qty * unitPrice;
    }, 0);

    if (totalCost <= 0) {
        await ExpenseModel.deleteOne({ referenceNo });
        return;
    }

    let category = await ExpenseCategoryModel.findOne({ name: 'Stock Purchase' });
    if (!category) {
        category = await ExpenseCategoryModel.create({
            name: 'Stock Purchase',
            description: 'Auto-synced daily product stock purchases',
            status: 'active',
        });
    } else if (category.status === 'archived') {
        category.status = 'active';
        await category.save();
    }

    await ExpenseModel.findOneAndUpdate(
        { referenceNo },
        {
            $set: {
                title: `Daily Stock Purchase (${dateKey})`,
                categoryId: category._id,
                amount: Number(totalCost.toFixed(2)),
                note: `Auto-synced from ${movements.length} stock-in entries on ${dateKey}`,
            },
            $setOnInsert: {
                referenceNo,
                createdBy: new mongoose.Types.ObjectId(userId),
            },
        },
        { upsert: true, new: true },
    );
}