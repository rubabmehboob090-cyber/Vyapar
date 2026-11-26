import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  PackageCheck,
  ShoppingCart,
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
  cancelPurchaseOrder,
  confirmPurchaseOrderReceived,
} from '../../services/distributorService';
import { PurchaseOrderRecord, PurchaseOrderStatus } from '../../types/vyapar';

interface PurchaseOrdersPageProps {
  purchaseOrders: PurchaseOrderRecord[];
  loading: boolean;
  onBrowseDistributors: () => void;
}

const PO_TABS: Array<'All' | PurchaseOrderStatus> = [
  'All',
  'Pending',
  'Accepted',
  'Dispatched',
  'Received',
  'Rejected',
  'Cancelled',
];

export function PurchaseOrdersPage({
  purchaseOrders,
  loading,
  onBrowseDistributors,
}: PurchaseOrdersPageProps) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'All' | PurchaseOrderStatus>('All');

  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrderRecord | null>(null);
  const [receivedQty, setReceivedQty] = useState('0');
  const [receiveNotes, setReceiveNotes] = useState('');
  const [receiveError, setReceiveError] = useState<string | null>(null);
  const [receiving, setReceiving] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<PurchaseOrderRecord | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const dispatchedCount = useMemo(
    () => purchaseOrders.filter((po) => po.status === 'Dispatched').length,
    [purchaseOrders]
  );

  const filtered = useMemo(() => {
    if (statusFilter === 'All') return purchaseOrders;
    return purchaseOrders.filter((po) => po.status === statusFilter);
  }, [purchaseOrders, statusFilter]);

  const openReceiveModal = (po: PurchaseOrderRecord) => {
    setReceiveTarget(po);
    setReceivedQty(String(po.items[0].quantity));
    setReceiveNotes('');
    setReceiveError(null);
  };

  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    setReceiveError(null);

    const qty = Number(receivedQty);
    const ordered = receiveTarget.items[0].quantity;
    if (!Number.isFinite(qty) || qty <= 0) {
      setReceiveError('Received quantity must be greater than zero.');
      return;
    }
    if (qty > ordered) {
      setReceiveError(
        `Received quantity (${qty}) cannot exceed ordered quantity (${ordered}).`
      );
      return;
    }

    setReceiving(true);
    try {
      await confirmPurchaseOrderReceived({
        purchaseOrderId: receiveTarget.purchaseOrderId,
        receivedQuantity: qty,
        notes: receiveNotes.trim() || undefined,
      });
      showToast(
        'Goods receipt confirmed',
        'success',
        `Added ${qty} ${receiveTarget.items[0].unit} of ${receiveTarget.items[0].productName} to your warehouse inventory.`
      );
      setReceiveTarget(null);
    } catch (err) {
      setReceiveError(extractFriendlyError(err));
    } finally {
      setReceiving(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await cancelPurchaseOrder(cancelTarget.purchaseOrderId, 'wholesaler');
      showToast('Purchase order cancelled', 'info');
      setCancelTarget(null);
    } catch (err) {
      showToast('Could not cancel purchase order', 'error', extractFriendlyError(err));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Distributor Purchase Orders</h2>
          <p className="mt-1 text-sm text-slate-600">
            Track replenishment orders from distributors and confirm physical goods receipt to increment warehouse stock.
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseDistributors}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Truck className="h-4 w-4" />
          New Purchase Order
        </button>
      </div>

      {dispatchedCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-900">
          <div className="flex items-center gap-2.5">
            <PackageCheck className="h-4 w-4 text-indigo-600 shrink-0" />
            <span>
              <strong>{dispatchedCount}</strong> dispatched shipment{dispatchedCount === 1 ? ' is' : 's are'} awaiting physical goods receipt confirmation before warehouse stock increases.
            </span>
          </div>
          {statusFilter !== 'Dispatched' && (
            <button
              type="button"
              onClick={() => setStatusFilter('Dispatched')}
              className="font-semibold text-indigo-800 underline underline-offset-2 whitespace-nowrap self-start sm:self-auto"
            >
              View Dispatched
            </button>
          )}
        </div>
      )}

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-200/60 p-1">
        {PO_TABS.map((tab) => (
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
          Loading purchase orders...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <ShoppingCart className="h-8 w-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            {purchaseOrders.length === 0
              ? 'No distributor purchase orders yet'
              : `No ${statusFilter} purchase orders`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Browse registered distributors to create a purchase order for low-stock warehouse products.
          </p>
          {purchaseOrders.length === 0 && (
            <button
              type="button"
              onClick={onBrowseDistributors}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Truck className="h-4 w-4" />
              Browse Distributors
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((po) => {
            const item = po.items[0];
            const canCancel = po.status === 'Pending' || po.status === 'Accepted';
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
                        Distributor: <strong className="text-slate-700">{po.distributorName}</strong>{' '}
                        ({po.distributorCity}) · {po.distributorPhone}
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
                        <span className="text-slate-500">Received Qty</span>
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
                      <span className="text-slate-500">
                        {po.status === 'Received' ? 'Final Received Value' : 'Order Total'}
                      </span>
                      <p className="font-mono tabular-nums font-bold text-slate-900 text-sm">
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
                    {canCancel && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(po)}
                        className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel PO
                      </button>
                    )}

                    {po.status === 'Dispatched' && (
                      <button
                        type="button"
                        onClick={() => openReceiveModal(po)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm Goods Received
                      </button>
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

      {/* Confirm Goods Received Modal */}
      {receiveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receive-po-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 id="receive-po-modal-title" className="text-base font-bold text-slate-900">
                  Confirm Physical Goods Received
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  PO #{receiveTarget.purchaseOrderId.slice(-8)} · {receiveTarget.distributorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiveTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close goods receipt modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReceive} className="mt-4 space-y-4">
              <div className="rounded-lg bg-slate-50 p-3 border border-slate-100 text-xs space-y-1">
                <p className="font-semibold text-slate-900">
                  {receiveTarget.items[0].productName}
                </p>
                <p className="text-slate-600 font-mono tabular-nums">
                  Dispatched Quantity: {formatQuantity(receiveTarget.items[0].quantity)}{' '}
                  {receiveTarget.items[0].unit} ·{' '}
                  {formatCurrency(receiveTarget.items[0].unitPrice)} / {receiveTarget.items[0].unit}
                </p>
              </div>

              <div>
                <label
                  htmlFor="po-received-quantity"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Actual Quantity Received ({receiveTarget.items[0].unit})
                </label>
                <input
                  id="po-received-quantity"
                  name="receivedQuantity"
                  type="number"
                  required
                  min={1}
                  max={receiveTarget.items[0].quantity}
                  step="1"
                  value={receivedQty}
                  onChange={(e) => setReceivedQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Record the exact physical units unloaded into your warehouse (up to{' '}
                  {formatQuantity(receiveTarget.items[0].quantity)} {receiveTarget.items[0].unit}).
                </p>
              </div>

              <div>
                <label
                  htmlFor="po-receive-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Receiving / Inspection Notes (Optional)
                </label>
                <textarea
                  id="po-receive-notes"
                  name="receiveNotes"
                  rows={2}
                  maxLength={300}
                  value={receiveNotes}
                  onChange={(e) => setReceiveNotes(e.target.value)}
                  placeholder="e.g., Received in good condition at warehouse bay 1."
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-emerald-900">Stock & Payable Total</span>
                <span className="font-mono font-bold tabular-nums text-emerald-900">
                  +{formatQuantity(Math.max(0, Number(receivedQty) || 0))}{' '}
                  {receiveTarget.items[0].unit} ·{' '}
                  {formatCurrency(
                    Math.max(0, Number(receivedQty) || 0) * receiveTarget.items[0].unitPrice
                  )}
                </span>
              </div>

              {receiveError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  {receiveError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={receiving}
                  onClick={() => setReceiveTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={receiving}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {receiving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Confirm Receipt & Add Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Purchase Order"
        description={
          cancelTarget
            ? `Cancel purchase order #${cancelTarget.purchaseOrderId.slice(-8)} for ${cancelTarget.items[0].quantity} ${cancelTarget.items[0].unit} of ${cancelTarget.items[0].productName}?`
            : ''
        }
        confirmLabel="Cancel Purchase Order"
        variant="danger"
        busy={cancelling}
        onConfirm={() => void handleConfirmCancel()}
        onClose={() => setCancelTarget(null)}
      />
    </div>
  );
}
