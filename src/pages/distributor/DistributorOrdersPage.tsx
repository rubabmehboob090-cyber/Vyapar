import React, { useMemo, useState } from 'react';
import {
  Check,
  ClipboardList,
  Loader2,
  Truck,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ProductImage } from '../../components/common/ProductImage';
import { PurchaseOrderStatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import {
  extractFriendlyError,
  formatCurrency,
  formatQuantity,
  formatTimestamp,
} from '../../lib/validation';
import {
  acceptPurchaseOrder,
  cancelPurchaseOrder,
  dispatchPurchaseOrder,
  rejectPurchaseOrder,
} from '../../services/distributorService';
import { PurchaseOrderRecord, PurchaseOrderStatus } from '../../types/vyapar';

interface DistributorOrdersPageProps {
  purchaseOrders: PurchaseOrderRecord[];
  loading: boolean;
}

const ORDER_TABS: Array<'All' | PurchaseOrderStatus> = [
  'All',
  'Pending',
  'Accepted',
  'Dispatched',
  'Received',
  'Rejected',
  'Cancelled',
];

type PoAction =
  | { po: PurchaseOrderRecord; type: 'accept' }
  | { po: PurchaseOrderRecord; type: 'dispatch' }
  | { po: PurchaseOrderRecord; type: 'cancel' };

export function DistributorOrdersPage({
  purchaseOrders,
  loading,
}: DistributorOrdersPageProps) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'All' | PurchaseOrderStatus>('All');
  const [actionDialog, setActionDialog] = useState<PoAction | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PurchaseOrderRecord | null>(null);
  const [rejectNotes, setRejectNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    if (statusFilter === 'All') return purchaseOrders;
    return purchaseOrders.filter((po) => po.status === statusFilter);
  }, [purchaseOrders, statusFilter]);

  const handleConfirmDialog = async () => {
    if (!actionDialog) return;
    const { po, type } = actionDialog;
    setBusy(true);
    try {
      if (type === 'accept') {
        await acceptPurchaseOrder(po.purchaseOrderId);
        showToast(
          'Purchase order accepted',
          'success',
          `Allocated ${po.items[0].quantity} ${po.items[0].unit} for ${po.wholesalerName}.`
        );
      } else if (type === 'dispatch') {
        await dispatchPurchaseOrder(po.purchaseOrderId);
        showToast(
          'Order marked as Dispatched',
          'success',
          `${po.wholesalerName} has been notified to confirm receipt when goods arrive.`
        );
      } else if (type === 'cancel') {
        await cancelPurchaseOrder(po.purchaseOrderId, 'distributor');
        showToast('Purchase order cancelled & stock released', 'info');
      }
      setActionDialog(null);
    } catch (err) {
      showToast('Action failed', 'error', extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusy(true);
    try {
      await rejectPurchaseOrder(rejectTarget.purchaseOrderId, rejectNotes.trim() || undefined);
      showToast('Purchase order rejected', 'info');
      setRejectTarget(null);
      setRejectNotes('');
    } catch (err) {
      showToast('Could not reject purchase order', 'error', extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const getDialogMeta = (action: PoAction | null) => {
    if (!action) {
      return { title: '', description: '', confirmLabel: '', variant: 'primary' as const };
    }
    const item = action.po.items[0];
    switch (action.type) {
      case 'accept':
        return {
          title: 'Accept Purchase Order',
          description: `Accept PO #${action.po.purchaseOrderId.slice(-8)} from ${action.po.wholesalerName} for ${item.quantity} ${item.unit} of ${item.productName}? This reserves the units from your available stock.`,
          confirmLabel: 'Accept Purchase Order',
          variant: 'emerald' as const,
        };
      case 'dispatch':
        return {
          title: 'Mark Purchase Order Dispatched',
          description: `Confirm dispatch of ${item.quantity} ${item.unit} of ${item.productName} to ${action.po.wholesalerName}. Your distributor inventory will be deducted immediately; wholesaler stock increases once they confirm physical receipt.`,
          confirmLabel: 'Mark Dispatched',
          variant: 'primary' as const,
        };
      case 'cancel':
        return {
          title: 'Cancel Accepted Purchase Order',
          description: `Cancel PO #${action.po.purchaseOrderId.slice(-8)} and release ${item.quantity} ${item.unit} back into your available catalogue?`,
          confirmLabel: 'Cancel & Release Stock',
          variant: 'danger' as const,
        };
    }
  };

  const meta = getDialogMeta(actionDialog);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Incoming Purchase Orders</h2>
        <p className="mt-1 text-sm text-slate-600">
          Review wholesaler replenishment requests, reserve stock, and dispatch confirmed shipments.
        </p>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-200/60 p-1">
        {ORDER_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              statusFilter === tab
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading incoming purchase orders...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <ClipboardList className="h-8 w-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            {purchaseOrders.length === 0
              ? 'No purchase orders received yet'
              : `No ${statusFilter} purchase orders`}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((po) => {
            const item = po.items[0];
            return (
              <div
                key={po.purchaseOrderId}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3.5">
                    <ProductImage
                      src={item.imageUrl}
                      alt={item.productName}
                      className="h-12 w-12"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {item.productName}
                        </h3>
                        <span className="font-mono text-xs text-slate-400">
                          #{po.purchaseOrderId.slice(-8)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Wholesaler: <strong className="text-slate-700">{po.wholesalerName}</strong>{' '}
                        ({po.wholesalerCity}) · {po.wholesalerPhone}
                      </p>
                    </div>
                  </div>
                  <PurchaseOrderStatusBadge status={po.status} />
                </div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                  <div className="flex flex-wrap items-center gap-6">
                    <div>
                      <span className="text-slate-500">Ordered Qty</span>
                      <p className="font-mono tabular-nums font-bold text-slate-900 text-sm">
                        {formatQuantity(item.quantity)} {item.unit}
                      </p>
                    </div>
                    {po.status === 'Received' && (
                      <div>
                        <span className="text-slate-500">Wholesaler Confirmed</span>
                        <p className="font-mono tabular-nums font-bold text-emerald-700 text-sm">
                          {formatQuantity(item.receivedQuantity)} {item.unit}
                        </p>
                      </div>
                    )}
                    <div>
                      <span className="text-slate-500">Unit Supply Price</span>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 text-sm">
                        {formatCurrency(item.unitPrice)} / {item.unit}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">PO Total</span>
                      <p className="font-mono tabular-nums font-bold text-emerald-700 text-sm">
                        {formatCurrency(
                          po.status === 'Received' ? po.receivedTotalAmount : po.totalAmount
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Created</span>
                      <p className="text-slate-700">{formatTimestamp(po.createdAt)}</p>
                    </div>
                    {po.dispatchedAt && (
                      <div>
                        <span className="text-slate-500">Dispatched</span>
                        <p className="text-indigo-700 font-medium">
                          {formatTimestamp(po.dispatchedAt)}
                        </p>
                      </div>
                    )}
                    {po.receivedAt && (
                      <div>
                        <span className="text-slate-500">Received</span>
                        <p className="text-emerald-700 font-medium">
                          {formatTimestamp(po.receivedAt)}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {po.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTarget(po);
                            setRejectNotes('');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => setActionDialog({ po, type: 'accept' })}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Accept PO
                        </button>
                      </>
                    )}

                    {po.status === 'Accepted' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setActionDialog({ po, type: 'cancel' })}
                          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => setActionDialog({ po, type: 'dispatch' })}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          Mark Dispatched
                        </button>
                      </>
                    )}

                    {po.status === 'Dispatched' && (
                      <span className="text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-1.5">
                        Awaiting wholesaler receipt confirmation
                      </span>
                    )}
                  </div>
                </div>

                {po.notes && (
                  <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                    <strong className="text-slate-800">Notes:</strong> {po.notes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-po-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <h3 id="reject-po-modal-title" className="text-base font-bold text-slate-900">
                Reject Purchase Order #{rejectTarget.purchaseOrderId.slice(-8)}
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close reject modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="reject-po-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Reason for Rejection (Optional)
                </label>
                <textarea
                  id="reject-po-notes"
                  name="rejectNotes"
                  rows={3}
                  maxLength={300}
                  value={rejectNotes}
                  onChange={(e) => setRejectNotes(e.target.value)}
                  placeholder="e.g., Batch currently under quality inspection, restocking next week."
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRejectTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(actionDialog)}
        title={meta.title}
        description={meta.description}
        confirmLabel={meta.confirmLabel}
        variant={meta.variant}
        busy={busy}
        onConfirm={() => void handleConfirmDialog()}
        onClose={() => setActionDialog(null)}
      />
    </div>
  );
}
