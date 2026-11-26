import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  History,
  PackageCheck,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ProductImage } from '../../components/common/ProductImage';
import { getOrderStatusLabel, OrderStatusBadge } from '../../components/common/StatusBadge';
import { ReservationDecisionModal } from '../../components/wholesaler/ReservationDecisionModal';
import { useToast } from '../../contexts/ToastContext';
import {
  extractFriendlyError,
  formatCurrency,
  formatQuantity,
  formatTimestamp,
} from '../../lib/validation';
import {
  cancelOrder,
  confirmOrderCollection,
  expireOrder,
  markOrderReadyForCollection,
} from '../../services/orderService';
import { InventoryRecord, OrderRecord, OrderStatus, StockMovement } from '../../types/vyapar';

interface OrderManagementPageProps {
  orders: OrderRecord[];
  inventory?: InventoryRecord[];
  stockMovements: StockMovement[];
  loading: boolean;
}

const STATUS_TABS: Array<'All' | OrderStatus> = [
  'All',
  'Pending',
  'Accepted',
  'Partially Accepted',
  'Ready for Collection',
  'Collected',
  'Rejected',
  'Cancelled',
  'Expired',
];

type DialogAction =
  | { order: OrderRecord; type: 'ready' }
  | { order: OrderRecord; type: 'collect' }
  | { order: OrderRecord; type: 'cancel' }
  | { order: OrderRecord; type: 'expire' };

export function OrderManagementPage({
  orders,
  inventory = [],
  stockMovements,
  loading,
}: OrderManagementPageProps) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [dialogAction, setDialogAction] = useState<DialogAction | null>(null);
  const [decision, setDecision] = useState<{
    order: OrderRecord;
    mode: 'accept' | 'reject';
    warehouseItem: InventoryRecord | null;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const invById = useMemo(() => {
    const map = new Map<string, InventoryRecord>();
    inventory.forEach((i) => map.set(i.inventoryId, i));
    return map;
  }, [inventory]);

  const filtered = useMemo(() => {
    if (statusFilter === 'All') return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const handleConfirmAction = async () => {
    if (!dialogAction) return;
    const { order, type } = dialogAction;
    setBusy(true);
    try {
      if (type === 'ready') {
        await markOrderReadyForCollection(order.orderId);
        showToast('Marked Ready for Pickup', 'success', 'Retailer has been notified.');
      } else if (type === 'collect') {
        await confirmOrderCollection(order.orderId);
        showToast(
          'Pickup confirmed & inventories synced',
          'success',
          `Warehouse stock reduced and ${order.retailerName}'s inventory increased by ${order.items[0].quantity} ${order.items[0].unit}.`
        );
      } else if (type === 'cancel') {
        await cancelOrder(order.orderId, 'wholesaler');
        showToast('Reservation cancelled & stock released', 'info');
      } else if (type === 'expire') {
        await expireOrder(order.orderId);
        showToast('Overdue reservation expired', 'info', 'Allocated stock returned to available pool.');
      }
      setDialogAction(null);
    } catch (err) {
      showToast('Order action failed', 'error', extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const getDialogProps = (action: DialogAction | null) => {
    if (!action) {
      return {
        title: '',
        description: '',
        confirmLabel: '',
        variant: 'primary' as const,
      };
    }
    const item = action.order.items[0];
    switch (action.type) {
      case 'ready':
        return {
          title: 'Mark Ready for Pickup',
          description: `Confirm that ${item.quantity} ${item.unit} of ${item.productName} is packed and ready for self-pickup by ${action.order.retailerName}. Physical stock remains allocated until pickup.`,
          confirmLabel: 'Mark Ready for Pickup',
          variant: 'primary' as const,
        };
      case 'collect':
        return {
          title: 'Confirm Pickup & Complete Sale',
          description: `Confirm ${action.order.retailerName} has collected ${item.quantity} ${item.unit} of ${item.productName}. This will atomically deduct your warehouse stock, record the sale & gross profit, and update the retailer's inventory.`,
          confirmLabel: 'Confirm Pickup',
          variant: 'emerald' as const,
        };
      case 'cancel':
        return {
          title: 'Cancel Reservation',
          description: `Cancel reservation #${action.order.orderId.slice(-8)} and release ${item.quantity} ${item.unit} back into available warehouse stock?`,
          confirmLabel: 'Cancel & Release Stock',
          variant: 'danger' as const,
        };
      case 'expire':
        return {
          title: 'Expire Overdue Reservation',
          description: `Reservation #${action.order.orderId.slice(-8)} passed its pickup window. Mark as Expired and release ${item.quantity} ${item.unit} back into available stock?`,
          confirmLabel: 'Expire & Release Stock',
          variant: 'danger' as const,
        };
    }
  };

  const dialogMeta = getDialogProps(dialogAction);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Reservation & Order Management</h2>
        <p className="mt-1 text-sm text-slate-600">
          Process reservations end-to-end: Pending → Accepted / Partially Accepted → Ready for Pickup → Completed (or Cancelled / Expired).
        </p>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-200/60 p-1">
        {STATUS_TABS.map((tab) => (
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
            {tab === 'All' ? 'All' : getOrderStatusLabel(tab)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading reservations...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <ClipboardList className="h-8 w-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            {orders.length === 0
              ? 'No reservations received yet'
              : `No ${statusFilter === 'All' ? '' : getOrderStatusLabel(statusFilter)} reservations`}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const item = order.items[0];
            const inv = invById.get(item.warehouseInventoryId) || null;
            const isAllocated =
              order.status === 'Accepted' || order.status === 'Partially Accepted';
            const isOverdue =
              isAllocated &&
              Boolean(order.expiresAt) &&
              Date.now() >= (order.expiresAt?.toMillis() ?? Infinity) + 10000;
            const wasPartial =
              item.requestedQuantity !== undefined && item.requestedQuantity > item.quantity;

            return (
              <div
                key={order.orderId}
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
                          #{order.orderId.slice(-8)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Retailer: <strong className="text-slate-700">{order.retailerName}</strong>{' '}
                        ({order.retailerCity}) · {order.retailerPhone}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isOverdue && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-orange-200 bg-orange-50 px-2 py-1 text-[11px] font-semibold text-orange-800">
                        <Clock className="h-3 w-3" />
                        Overdue
                      </span>
                    )}
                    <OrderStatusBadge status={order.status} />
                  </div>
                </div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
                  <div className="flex flex-wrap items-center gap-6">
                    <div>
                      <span className="text-slate-500">
                        {wasPartial ? 'Allocated / Requested' : 'Quantity'}
                      </span>
                      <p className="font-mono tabular-nums font-bold text-slate-900 text-sm">
                        {wasPartial
                          ? `${formatQuantity(item.quantity)} / ${formatQuantity(item.requestedQuantity!)} ${item.unit}`
                          : `${formatQuantity(item.quantity)} ${item.unit}`}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Unit Price</span>
                      <p className="font-mono tabular-nums font-semibold text-slate-900 text-sm">
                        {formatCurrency(item.unitPrice)} / {item.unit}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Order Total</span>
                      <p className="font-mono tabular-nums font-bold text-emerald-700 text-sm">
                        {formatCurrency(order.totalAmount)}
                      </p>
                    </div>
                    {order.status === 'Collected' && order.grossProfit !== undefined && (
                      <div>
                        <span className="text-slate-500">Gross Profit</span>
                        <p className="font-mono tabular-nums font-bold text-slate-900 text-sm">
                          {formatCurrency(order.grossProfit)}
                        </p>
                      </div>
                    )}
                    <div>
                      <span className="text-slate-500">Created</span>
                      <p className="text-slate-700">{formatTimestamp(order.createdAt)}</p>
                    </div>
                    {isAllocated && order.expiresAt && (
                      <div>
                        <span className="text-slate-500">Expires</span>
                        <p className={isOverdue ? 'text-orange-700 font-semibold' : 'text-slate-700'}>
                          {formatTimestamp(order.expiresAt)}
                        </p>
                      </div>
                    )}
                    {order.collectedAt && (
                      <div>
                        <span className="text-slate-500">Completed</span>
                        <p className="text-emerald-700 font-medium">
                          {formatTimestamp(order.collectedAt)}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Lifecycle Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {order.status === 'Pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setDecision({ order, mode: 'reject', warehouseItem: inv })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDecision({ order, mode: 'accept', warehouseItem: inv })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Accept / Partial
                        </button>
                      </>
                    )}

                    {isAllocated && (
                      <>
                        {isOverdue && (
                          <button
                            type="button"
                            onClick={() => setDialogAction({ order, type: 'expire' })}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-semibold text-orange-800 hover:bg-orange-100"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            Expire Overdue
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDialogAction({ order, type: 'cancel' })}
                          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => setDialogAction({ order, type: 'ready' })}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <PackageCheck className="h-3.5 w-3.5" />
                          Mark Ready for Pickup
                        </button>
                      </>
                    )}

                    {order.status === 'Ready for Collection' && (
                      <button
                        type="button"
                        onClick={() => setDialogAction({ order, type: 'collect' })}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm Pickup
                      </button>
                    )}
                  </div>
                </div>

                {order.note && (
                  <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                    <strong className="text-slate-800">Note:</strong> {order.note}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Warehouse Stock Movements History */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">
            Warehouse Stock Movement History
          </h3>
        </div>
        {stockMovements.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No stock movements recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Product</th>
                  <th className="py-3 px-3">Movement Type</th>
                  <th className="py-3 px-3">Reference</th>
                  <th className="py-3 px-3 text-right">Quantity Change</th>
                  <th className="py-3 px-5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {stockMovements.slice(0, 25).map((mov) => (
                  <tr key={mov.movementId} className="hover:bg-slate-50/60">
                    <td className="py-3 px-5 font-medium text-slate-900">{mov.productName}</td>
                    <td className="py-3 px-3 text-xs text-slate-700 capitalize">
                      {mov.movementType.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-500">
                      {mov.referenceId.slice(-10)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${
                        mov.quantityChange >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {mov.quantityChange >= 0 ? '+' : ''}
                      {formatQuantity(mov.quantityChange)} {mov.unit}
                    </td>
                    <td className="py-3 px-5 text-right text-xs text-slate-500">
                      {formatTimestamp(mov.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ReservationDecisionModal
        open={Boolean(decision)}
        order={decision?.order || null}
        mode={decision?.mode || 'accept'}
        warehouseItem={decision?.warehouseItem || null}
        onClose={() => setDecision(null)}
      />

      <ConfirmDialog
        open={Boolean(dialogAction)}
        title={dialogMeta.title}
        description={dialogMeta.description}
        confirmLabel={dialogMeta.confirmLabel}
        variant={dialogMeta.variant}
        busy={busy}
        onConfirm={() => void handleConfirmAction()}
        onClose={() => setDialogAction(null)}
      />
    </div>
  );
}
