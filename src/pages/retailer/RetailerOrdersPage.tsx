import { useMemo, useState } from 'react';
import { Clock, MapPin, Phone, ShoppingBag } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ProductImage } from '../../components/common/ProductImage';
import { getOrderStatusLabel, OrderStatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../contexts/ToastContext';
import {
  extractFriendlyError,
  formatCurrency,
  formatQuantity,
  formatTimestamp,
} from '../../lib/validation';
import { cancelOrder, expireOrder } from '../../services/orderService';
import { OrderRecord, OrderStatus } from '../../types/vyapar';

interface RetailerOrdersPageProps {
  orders: OrderRecord[];
  loading: boolean;
  onBrowseMarketplace: () => void;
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

export function RetailerOrdersPage({
  orders,
  loading,
  onBrowseMarketplace,
}: RetailerOrdersPageProps) {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<'All' | OrderStatus>('All');
  const [actionTarget, setActionTarget] = useState<{
    order: OrderRecord;
    mode: 'cancel' | 'expire';
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const filtered = useMemo(() => {
    if (statusFilter === 'All') return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const handleConfirmAction = async () => {
    if (!actionTarget) return;
    setActionBusy(true);
    try {
      if (actionTarget.mode === 'expire') {
        await expireOrder(actionTarget.order.orderId);
        showToast(
          'Reservation expired',
          'info',
          'The reservation pickup window elapsed and wholesaler allocation was released.'
        );
      } else {
        await cancelOrder(actionTarget.order.orderId, 'retailer');
        const wasAllocated =
          actionTarget.order.status === 'Accepted' ||
          actionTarget.order.status === 'Partially Accepted';
        showToast(
          'Reservation cancelled',
          'success',
          wasAllocated
            ? 'Reservation cancelled and wholesaler stock allocation released.'
            : 'Pending reservation cancelled.'
        );
      }
      setActionTarget(null);
    } catch (err) {
      showToast('Action failed', 'error', extractFriendlyError(err));
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">My Reservations & Orders</h2>
        <p className="mt-1 text-sm text-slate-600">
          Track reservation approvals, partial allocations, pickup readiness, expirations, and automatic shop restocks.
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
          Loading your reservations...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <ShoppingBag className="h-8 w-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            {orders.length === 0
              ? 'No reservations yet'
              : `No ${statusFilter === 'All' ? '' : getOrderStatusLabel(statusFilter)} reservations`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Browse wholesaler catalogues to compare listed prices and submit a reservation request.
          </p>
          {orders.length === 0 && (
            <button
              type="button"
              onClick={onBrowseMarketplace}
              className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Browse Wholesalers
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const item = order.items[0];
            const isAllocated =
              order.status === 'Accepted' || order.status === 'Partially Accepted';
            const canCancel = order.status === 'Pending' || isAllocated;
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
                        <span className="text-xs font-mono text-slate-400">
                          #{order.orderId.slice(-8)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Requested {formatTimestamp(order.createdAt)} · Self-Pickup
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isOverdue && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-orange-200 bg-orange-50 px-2 py-1 text-[11px] font-semibold text-orange-800">
                        <Clock className="h-3 w-3" />
                        Window Elapsed
                      </span>
                    )}
                    <OrderStatusBadge status={order.status} />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="space-y-1">
                    <p className="font-semibold text-slate-700">Reservation Summary</p>
                    <p className="text-slate-600 tabular-nums">
                      {wasPartial ? 'Approved / Requested:' : 'Quantity:'}{' '}
                      <strong className="font-mono text-slate-900">
                        {wasPartial
                          ? `${formatQuantity(item.quantity)} / ${formatQuantity(item.requestedQuantity!)} ${item.unit}`
                          : `${formatQuantity(item.quantity)} ${item.unit}`}
                      </strong>
                    </p>
                    <p className="text-slate-600 tabular-nums">
                      Unit Price:{' '}
                      <strong className="font-mono text-slate-900">
                        {formatCurrency(item.unitPrice)}
                      </strong>
                    </p>
                    <p className="text-slate-600 tabular-nums">
                      Total Amount:{' '}
                      <strong className="font-mono text-emerald-700">
                        {formatCurrency(order.totalAmount)}
                      </strong>
                    </p>
                    {isAllocated && order.expiresAt && (
                      <p className="text-slate-500">
                        Pickup before:{' '}
                        <span className={isOverdue ? 'text-orange-700 font-semibold' : 'text-slate-700'}>
                          {formatTimestamp(order.expiresAt)}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <p className="font-semibold text-slate-700">Wholesaler Pickup Details</p>
                    <p className="font-medium text-slate-900">{order.wholesalerName}</p>
                    <p className="flex items-start gap-1.5 text-slate-600">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        {order.wholesalerAddress}, {order.wholesalerCity}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600 font-mono">
                      <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>{order.wholesalerPhone}</span>
                    </p>
                  </div>

                  <div className="flex flex-col justify-between items-start md:items-end gap-2">
                    {order.status === 'Ready for Collection' && (
                      <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        Ready at wholesaler warehouse. Wholesaler will confirm pickup to sync your shop stock.
                      </p>
                    )}
                    {order.status === 'Collected' && order.collectedAt && (
                      <p className="text-xs text-slate-500">
                        Completed on {formatTimestamp(order.collectedAt)} · Stock synced automatically
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {isOverdue && (
                        <button
                          type="button"
                          onClick={() => setActionTarget({ order, mode: 'expire' })}
                          className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-800 hover:bg-orange-100 transition-colors"
                        >
                          Mark Expired
                        </button>
                      )}
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => setActionTarget({ order, mode: 'cancel' })}
                          className={`rounded-lg border bg-white px-3.5 py-2 text-xs font-semibold transition-colors ${
                            order.status === 'Pending'
                              ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {order.status === 'Pending'
                            ? 'Cancel Pending Request'
                            : 'Cancel Reservation'}
                        </button>
                      )}
                    </div>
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

      <ConfirmDialog
        open={Boolean(actionTarget)}
        title={
          actionTarget?.mode === 'expire'
            ? 'Expire Overdue Reservation'
            : actionTarget?.order.status === 'Pending'
            ? 'Cancel Pending Reservation'
            : 'Cancel Approved Reservation'
        }
        description={
          actionTarget?.mode === 'expire'
            ? `Mark overdue reservation for ${actionTarget.order.items[0].productName} as Expired and release allocated wholesaler stock?`
            : actionTarget?.order.status !== 'Pending'
            ? `Cancel your reservation for ${actionTarget?.order.items[0].quantity} ${actionTarget?.order.items[0].unit} of ${actionTarget?.order.items[0].productName}? This will immediately release the wholesaler's allocated stock.`
            : `Cancel your pending reservation request for ${actionTarget?.order.items[0].quantity} ${actionTarget?.order.items[0].unit} of ${actionTarget?.order.items[0].productName}?`
        }
        confirmLabel={actionTarget?.mode === 'expire' ? 'Confirm Expiry' : 'Confirm Cancellation'}
        variant="danger"
        busy={actionBusy}
        onConfirm={() => void handleConfirmAction()}
        onClose={() => setActionTarget(null)}
      />
    </div>
  );
}
