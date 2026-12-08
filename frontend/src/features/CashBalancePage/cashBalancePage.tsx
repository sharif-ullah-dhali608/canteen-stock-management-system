import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    ArrowUpRight,
    Calendar,
    Check,
    CheckCircle2,
    Coins,
    FileText,
    Landmark,
    Plus,
    Receipt,
    Search,
    TrendingUp,
    UserCheck,
    Wallet,
    X,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { api, getErrorMessage } from '@/lib/api';
import { PaginatedResponse } from '@/types';

export interface DailyBalanceRecord {
    _id: string;
    date: string;
    openingBalance: number;
    totalSell: number;
    closingBalance: number;
    cashTaken: number;
    takenBy?: string;
    takenReason?: string;
    remainingCash: number;
    notes?: string;
    status?: 'open' | 'closed';
    recordedBy?: {
        fullName: string;
    };
    createdAt: string;
}

type ModalMode = 'opening' | 'sell' | 'closing' | null;

export function CashBalancePage() {
    const queryClient = useQueryClient();
    const todayStr = new Date().toISOString().split('T')[0];

    // Modal States
    const [activeModal, setActiveModal] = useState<ModalMode>(null);
    const [date, setDate] = useState(todayStr);
    const [amount, setAmount] = useState<number>(0);
    const [cashTaken, setCashTaken] = useState<number>(0);
    const [takenBy, setTakenBy] = useState('');
    const [takenReason, setTakenReason] = useState('');
    const [notes, setNotes] = useState('');

    // Search & Feedback States
    const [searchQuery, setSearchQuery] = useState('');
    const [errorMsg, setErrorMsg] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const { data, isLoading } = useQuery({
        queryKey: ['daily-balances'],
        queryFn: async () =>
            (
                await api.get<PaginatedResponse<DailyBalanceRecord>>('/daily-balances', {
                    params: { limit: 50 },
                })
            ).data,
    });

    const records = data?.data ?? [];

    const stats = useMemo(() => {
        const latest = records[0];
        const cumulativeSell = records.reduce((sum, r) => sum + (r.totalSell || 0), 0);
        return {
            latestOpening: latest?.openingBalance ?? 0,
            latestClosing: latest?.closingBalance ?? 0,
            latestRemaining: latest?.remainingCash ?? latest?.closingBalance ?? 0,
            cumulativeSell,
        };
    }, [records]);

    const filteredRecords = useMemo(() => {
        const q = searchQuery.toLowerCase();
        return records.filter(
            (r) =>
                r.date.toLowerCase().includes(q) ||
                (r.takenBy && r.takenBy.toLowerCase().includes(q)) ||
                (r.takenReason && r.takenReason.toLowerCase().includes(q)) ||
                (r.notes && r.notes.toLowerCase().includes(q)),
        );
    }, [records, searchQuery]);

    const existingRecordForDate = useMemo(
        () => records.find((r) => r.date === date),
        [records, date],
    );

    // Canteen Off এর সময় ক্যাশে অবশিষ্ট টাকার হিসাব
    const previewRemainingCash = useMemo(() => {
        return Number(Math.max(0, (amount || 0) - (cashTaken || 0)).toFixed(2));
    }, [amount, cashTaken]);

    const openModal = (mode: Exclude<ModalMode, null>, targetDate = todayStr) => {
        setErrorMsg('');
        setActiveModal(mode);
        setDate(targetDate);

        const existing = records.find((r) => r.date === targetDate);
        if (mode === 'opening') {
            // আগের দিনের Remaining Cash থাকলে সেটিকে ডিফল্ট Opening হিসেবে দেখানো
            const previousRecord = records.find((r) => r.date < targetDate);
            setAmount(existing?.openingBalance ?? previousRecord?.remainingCash ?? 0);
        } else if (mode === 'sell') {
            setAmount(existing?.totalSell ?? 0);
        } else {
            setAmount(
                existing?.closingBalance ?? (existing ? existing.openingBalance + existing.totalSell : 0),
            );
        }

        setCashTaken(existing?.cashTaken ?? 0);
        setTakenBy(existing?.takenBy ?? '');
        setTakenReason(existing?.takenReason ?? '');
        setNotes(existing?.notes ?? '');
    };

    const handleDateChangeInModal = (newDate: string) => {
        setDate(newDate);
        const existing = records.find((r) => r.date === newDate);
        if (!existing) {
            setAmount(0);
            setCashTaken(0);
            setTakenBy('');
            setTakenReason('');
            setNotes('');
            return;
        }
        if (activeModal === 'opening') setAmount(existing.openingBalance);
        else if (activeModal === 'sell') setAmount(existing.totalSell);
        else setAmount(existing.closingBalance);

        setCashTaken(existing.cashTaken ?? 0);
        setTakenBy(existing.takenBy ?? '');
        setTakenReason(existing.takenReason ?? '');
        setNotes(existing.notes ?? '');
    };

    const saveMutation = useMutation({
        mutationFn: async () => {
            const existing = records.find((r) => r.date === date);

            if (activeModal === 'closing' && cashTaken > amount) {
                throw new Error('Cash taken cannot be greater than Closing Balance.');
            }
            if (activeModal === 'closing' && cashTaken > 0 && (!takenBy.trim() || !takenReason.trim())) {
                throw new Error('Please enter who took the cash and the reason.');
            }

            const payload: Record<string, unknown> = {
                date,
                notes: notes.trim(),
            };

            if (activeModal === 'opening') {
                payload.openingBalance = amount;
                payload.status = existing?.status ?? 'open';
            } else if (activeModal === 'sell') {
                payload.totalSell = amount;
                payload.status = existing?.status ?? 'open';
            } else if (activeModal === 'closing') {
                payload.closingBalance = amount;
                payload.cashTaken = cashTaken;
                payload.takenBy = cashTaken > 0 ? takenBy.trim() : '';
                payload.takenReason = cashTaken > 0 ? takenReason.trim() : '';
                payload.status = 'closed';
            }

            if (existing) {
                return api.patch(`/daily-balances/${existing._id}`, payload);
            }

            return api.post('/daily-balances', {
                date,
                openingBalance: activeModal === 'opening' ? amount : 0,
                totalSell: activeModal === 'sell' ? amount : 0,
                closingBalance: activeModal === 'closing' ? amount : undefined,
                cashTaken: activeModal === 'closing' ? cashTaken : 0,
                takenBy: activeModal === 'closing' && cashTaken > 0 ? takenBy.trim() : '',
                takenReason: activeModal === 'closing' && cashTaken > 0 ? takenReason.trim() : '',
                notes: notes.trim(),
                status: activeModal === 'closing' ? 'closed' : 'open',
            });
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['daily-balances'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
            const label =
                activeModal === 'opening'
                    ? 'Opening Balance'
                    : activeModal === 'sell'
                        ? 'Total Sell'
                        : 'Closing Balance & Cash Handover';
            setSuccessMsg(`${label} for ${date} saved successfully.`);
            setActiveModal(null);
            setErrorMsg('');
            setTimeout(() => setSuccessMsg(''), 4000);
        },
        onError: (err) => {
            setErrorMsg(getErrorMessage(err));
        },
    });

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (!date || !activeModal) return;
        saveMutation.mutate();
    };

    const modalMeta = {
        opening: {
            title: 'Record Opening Balance',
            subtitle: 'Enter the starting cash balance in the drawer.',
            fieldLabel: 'Opening Balance (Tk)',
            badgeColor: 'bg-slate-100 text-slate-700',
            buttonColor: 'bg-slate-800 hover:bg-slate-900',
            icon: <Wallet className="h-5 w-5" />,
        },
        sell: {
            title: 'Record Total Sell',
            subtitle: 'Enter total sales revenue for the selected date.',
            fieldLabel: 'Total Sell (Tk)',
            badgeColor: 'bg-teal-50 text-teal-600',
            buttonColor: 'bg-teal-600 hover:bg-teal-700',
            icon: <Coins className="h-5 w-5" />,
        },
        closing: {
            title: 'Canteen Off & Closing Balance',
            subtitle: 'Record closing cash, cash taken out, and remaining cash in drawer.',
            fieldLabel: 'Total Closing Balance (Tk)',
            badgeColor: 'bg-emerald-50 text-emerald-600',
            buttonColor: 'bg-emerald-600 hover:bg-emerald-700',
            icon: <Landmark className="h-5 w-5" />,
        },
    };

    return (
        <div className="space-y-6">
            {/* Page Header & 3 Action Buttons */}
            <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
                <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-600">
                        Cash & Sales Register
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">Opening, Closing & Total Sell</h1>
                    <p className="mt-0.5 text-sm text-slate-500">
                        Track daily cash flow, canteen closing handover, and drawer cash balance.
                    </p>
                </div>

                {/* 3 Separate Modal Trigger Buttons */}
                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => openModal('opening')}
                        className="btn h-11 gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 shadow-sm hover:border-slate-400 hover:bg-slate-50"
                    >
                        <Wallet className="h-4 w-4 text-slate-600" />
                        Opening Balance
                    </button>

                    <button
                        type="button"
                        onClick={() => openModal('sell')}
                        className="btn h-11 gap-2 rounded-xl border-none bg-teal-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-teal-700"
                    >
                        <Plus className="h-4 w-4" />
                        Total Sell
                    </button>

                    <button
                        type="button"
                        onClick={() => openModal('closing')}
                        className="btn h-11 gap-2 rounded-xl border-none bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
                    >
                        <Landmark className="h-4 w-4" />
                        Closing Balance (Canteen Off)
                    </button>
                </div>
            </div>

            {/* Summary Stat Cards (4 Columns) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 border-l-4 border-l-slate-500 bg-white p-4 shadow-sm">
                    <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                        <Wallet className="h-5 w-5" />
                    </div>
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Latest Opening
                        </p>
                        <p className="mt-0.5 text-xl font-extrabold text-slate-800">
                            Tk {stats.latestOpening.toLocaleString()}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3.5 rounded-2xl border border-teal-200/70 border-l-4 border-l-teal-500 bg-white p-4 shadow-sm">
                    <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                        <TrendingUp className="h-5 w-5" />
                    </div>
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Total Sell (Listed)
                        </p>
                        <p className="mt-0.5 text-xl font-extrabold text-teal-700">
                            Tk {stats.cumulativeSell.toLocaleString()}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3.5 rounded-2xl border border-sky-200/70 border-l-4 border-l-sky-500 bg-white p-4 shadow-sm">
                    <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                        <Landmark className="h-5 w-5" />
                    </div>
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Latest Closing
                        </p>
                        <p className="mt-0.5 text-xl font-extrabold text-sky-700">
                            Tk {stats.latestClosing.toLocaleString()}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-200/70 border-l-4 border-l-emerald-500 bg-white p-4 shadow-sm">
                    <div className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                        <Coins className="h-5 w-5" />
                    </div>
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Cash in Drawer
                        </p>
                        <p className="mt-0.5 text-xl font-extrabold text-emerald-600">
                            Tk {stats.latestRemaining.toLocaleString()}
                        </p>
                    </div>
                </div>
            </div>

            {/* Feedback Alerts */}
            {errorMsg && !activeModal && (
                <div role="alert" className="alert alert-error rounded-2xl py-3 text-sm shadow-sm">
                    <span>{errorMsg}</span>
                </div>
            )}
            {successMsg && (
                <div role="status" className="alert alert-success rounded-2xl py-3 text-sm shadow-sm">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{successMsg}</span>
                </div>
            )}

            {/* Daily Balance Ledger Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 border-l-4 border-l-teal-500 bg-white shadow-sm">
                <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-6">
                    <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-slate-800">Daily Balance & Handover Ledger</h2>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
                            {filteredRecords.length}
                        </span>
                    </div>

                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search date, receiver, reason..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="input input-bordered input-sm h-9 w-full rounded-xl pl-9 text-sm sm:w-64 focus:border-teal-500 focus:outline-none"
                        />
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="table w-full">
                        <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                <th className="py-3.5 pl-6">Date</th>
                                <th className="py-3.5">Opening</th>
                                <th className="py-3.5">Total Sell</th>
                                <th className="py-3.5">Closing</th>
                                <th className="py-3.5">Cash Taken & Purpose</th>
                                <th className="py-3.5">Cash in Drawer</th>
                                <th className="py-3.5">Status</th>
                                <th className="py-3.5 pr-6 text-right">Quick Update</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={8} className="py-12 text-center text-slate-400">
                                        <span className="loading loading-spinner loading-md text-teal-600" />
                                    </td>
                                </tr>
                            ) : filteredRecords.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="py-12 text-center">
                                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                                            <Receipt className="h-6 w-6" />
                                        </div>
                                        <p className="mt-3 text-sm font-bold text-slate-700">
                                            No daily balance records found
                                        </p>
                                        <p className="mt-1 text-xs text-slate-400">
                                            Click Opening Balance, Total Sell, or Closing Balance above to add an entry.
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                filteredRecords.map((r) => (
                                    <tr key={r._id} className="transition-colors hover:bg-slate-50/80">
                                        <td className="py-3.5 pl-6">
                                            <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                                                <Calendar className="h-3.5 w-3.5 text-teal-600" />
                                                {r.date}
                                            </span>
                                        </td>

                                        <td className="py-3.5 font-semibold text-slate-700">
                                            Tk {r.openingBalance.toFixed(2)}
                                        </td>

                                        <td className="py-3.5 font-bold text-teal-700">
                                            + Tk {r.totalSell.toFixed(2)}
                                        </td>

                                        <td className="py-3.5 font-bold text-slate-800">
                                            Tk {r.closingBalance.toFixed(2)}
                                        </td>

                                        <td className="py-3.5">
                                            {r.cashTaken > 0 ? (
                                                <div className="space-y-0.5">
                                                    <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-600">
                                                        <ArrowUpRight className="h-3 w-3" />- Tk {r.cashTaken.toFixed(2)}
                                                    </span>
                                                    <p className="text-xs font-semibold text-slate-700">
                                                        By: <span className="text-slate-900">{r.takenBy}</span>
                                                    </p>
                                                    <p className="text-[11px] text-slate-500">Reason: {r.takenReason}</p>
                                                </div>
                                            ) : (
                                                <span className="text-xs text-slate-400">No cash taken</span>
                                            )}
                                        </td>

                                        <td className="py-3.5">
                                            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
                                                <Check className="h-3 w-3" />
                                                Tk {(r.remainingCash ?? r.closingBalance).toFixed(2)}
                                            </span>
                                        </td>

                                        <td className="py-3.5">
                                            <StatusBadge status={r.status ?? 'open'} />
                                        </td>

                                        <td className="py-3.5 pr-6 text-right">
                                            <div className="inline-flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => openModal('opening', r.date)}
                                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                                >
                                                    Opening
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openModal('sell', r.date)}
                                                    className="rounded-lg border border-teal-200 bg-teal-50/70 px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-100"
                                                >
                                                    Sell
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openModal('closing', r.date)}
                                                    className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                                                >
                                                    Closing
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal for Opening Balance / Total Sell / Closing Balance */}
            {activeModal && (
                <dialog className="modal modal-open">
                    <div className="modal-box max-w-lg rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl">
                        {/* Modal Header */}
                        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
                            <div className="flex items-center gap-3">
                                <div
                                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${modalMeta[activeModal].badgeColor}`}
                                >
                                    {modalMeta[activeModal].icon}
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-slate-900">
                                        {modalMeta[activeModal].title}
                                    </h3>
                                    <p className="text-xs text-slate-500">{modalMeta[activeModal].subtitle}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveModal(null)}
                                className="btn btn-square btn-ghost btn-sm text-slate-400 hover:text-slate-700"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        {/* Modal Form */}
                        <form onSubmit={handleSubmit}>
                            <div className="max-h-[75vh] space-y-4 overflow-y-auto p-6">
                                {errorMsg && (
                                    <div role="alert" className="alert alert-error rounded-xl py-2.5 text-sm">
                                        {errorMsg}
                                    </div>
                                )}

                                {/* Date Input */}
                                <div>
                                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                                        <Calendar className="h-3.5 w-3.5 text-teal-600" />
                                        Date <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={date}
                                        onChange={(e) => handleDateChangeInModal(e.target.value)}
                                        className="input input-bordered input-sm h-10 w-full rounded-xl text-sm font-medium focus:border-teal-500 focus:outline-none"
                                    />
                                    {existingRecordForDate && (
                                        <p className="mt-1 text-[11px] font-medium text-teal-600">
                                            Record for {date}: Opening Tk {existingRecordForDate.openingBalance} • Sell Tk{' '}
                                            {existingRecordForDate.totalSell}
                                        </p>
                                    )}
                                </div>

                                {/* Amount Input */}
                                <div>
                                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                                        {modalMeta[activeModal].fieldLabel} <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        required
                                        autoFocus
                                        placeholder="0.00"
                                        value={amount}
                                        onChange={(e) => setAmount(Number(e.target.value))}
                                        className="input input-bordered input-sm h-11 w-full rounded-xl text-base font-extrabold text-slate-900 focus:border-teal-500 focus:outline-none"
                                    />
                                </div>

                                {/* Canteen Off: Cash Handover / Taken Out Section (Only in Closing Modal) */}
                                {activeModal === 'closing' && (
                                    <div className="space-y-3 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4">
                                        <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
                                            Canteen Off — Cash Handover / Withdrawal
                                        </p>

                                        <div>
                                            <label className="mb-1 block text-xs font-bold text-slate-700">
                                                Cash Taken Out (Tk)
                                            </label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                max={amount}
                                                placeholder="0.00 (Leave 0 if no cash taken)"
                                                value={cashTaken}
                                                onChange={(e) => setCashTaken(Number(e.target.value))}
                                                className="input input-bordered input-sm h-10 w-full rounded-xl bg-white text-sm font-bold text-rose-600 focus:border-teal-500 focus:outline-none"
                                            />
                                        </div>

                                        {cashTaken > 0 && (
                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                                <div>
                                                    <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-700">
                                                        <UserCheck className="h-3.5 w-3.5 text-teal-600" />
                                                        Taken By (Name) <span className="text-rose-500">*</span>
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        placeholder="e.g. MD. Rahim / Owner"
                                                        value={takenBy}
                                                        onChange={(e) => setTakenBy(e.target.value)}
                                                        className="input input-bordered input-sm h-10 w-full rounded-xl bg-white text-sm focus:border-teal-500 focus:outline-none"
                                                    />
                                                </div>

                                                <div>
                                                    <label className="mb-1 block text-xs font-bold text-slate-700">
                                                        Reason / Purpose <span className="text-rose-500">*</span>
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        placeholder="e.g. Owner handover, Bank deposit"
                                                        value={takenReason}
                                                        onChange={(e) => setTakenReason(e.target.value)}
                                                        className="input input-bordered input-sm h-10 w-full rounded-xl bg-white text-sm focus:border-teal-500 focus:outline-none"
                                                    />
                                                </div>
                                            </div>
                                        )}

                                        {/* Remaining Cash in Drawer Preview */}
                                        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
                                            <span className="text-xs font-bold text-emerald-800">
                                                Remaining Cash in Drawer (Canteen Off):
                                            </span>
                                            <span className="font-mono text-base font-extrabold text-emerald-700">
                                                Tk {previewRemainingCash.toLocaleString()}
                                            </span>
                                        </div>
                                    </div>
                                )}

                                {/* Notes */}
                                <div>
                                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                                        <FileText className="h-3.5 w-3.5 text-slate-400" />
                                        Notes (Optional)
                                    </label>
                                    <textarea
                                        rows={2}
                                        placeholder="Additional remarks..."
                                        value={notes}
                                        onChange={(e) => setNotes(e.target.value)}
                                        className="textarea textarea-bordered w-full rounded-xl text-sm focus:border-teal-500 focus:outline-none"
                                    />
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
                                <button
                                    type="button"
                                    onClick={() => setActiveModal(null)}
                                    className="btn btn-ghost btn-sm h-10 rounded-xl px-4 text-slate-600"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saveMutation.isPending}
                                    className={`btn btn-sm h-10 gap-1.5 rounded-xl border-none px-5 text-sm font-semibold text-white shadow-sm ${modalMeta[activeModal].buttonColor}`}
                                >
                                    {saveMutation.isPending ? (
                                        <span className="loading loading-spinner loading-xs" />
                                    ) : (
                                        <>
                                            <Check className="h-4 w-4" />
                                            Save
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                    <form method="dialog" className="modal-backdrop bg-slate-900/40 backdrop-blur-[1px]">
                        <button onClick={() => setActiveModal(null)}>close</button>
                    </form>
                </dialog>
            )}
        </div>
    );
}