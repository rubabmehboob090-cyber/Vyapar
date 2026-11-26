import { useMemo, useState } from 'react';
import { Check, Inbox, Phone, X } from 'lucide-react';
import { ProductImage } from '../../components/common/ProductImage';
import { OrderStatusBadge } from '../../components/common/StatusBadge';
import { ReservationDecisionModal } from '../../components/wholesaler/ReservationDecisionModal';
import {
  formatCurrency,
  formatQuantity,
  formatTimestamp,
} from '../../lib/validation';
import { InventoryRecord, OrderRecord } from '../../types/vyapar';

interface IncomingOrdersPageProps {
  orders: OrderRecord[];
  inventory: InventoryRecord[];
  loading: boolean;
}

export function IncomingOrdersPage({
  orders,
  inventory,
  loading,
}: IncomingOrdersPageProps) {
  const [decision, setDecision] = useState<{
    order: OrderRecord;
    mode: 'accept' | 'reject';
    warehouseItem: InventoryRecord | null;
  } | null>(null);

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === 'Pending'),
    [orders]
  );

  const invById = useMemo(() => {
    const map = new Map<string, InventoryRecord>();
    inventory.forEach((i) => map.set(i.inventoryId, i));
    return map;
  }, [inventory]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Incoming Reservations</h2>
        <p className="mt-1 text-sm text-slate-600">
          Review pending retailer reservation requests. Accept full quantity, partially allocate available stock, or reject.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading incoming reservations...
        </div>
      ) : pendingOrders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Inbox className="h-8 w-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            No pending reservation requests
          </p>
          <p className="mt-1 text-xs text-slate-500">
            New retailer requests awaiting review will appear here immediately.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {pendingOrders.map((order) => {
            const item = order.items[0];
            const inv = invById.get(item.warehouseInventoryId) || null;
            const available = inv
              ? Math.max(0, inv.quantityOnHand - inv.reservedQuantity)
              : 0;
            const sufficient = available >= item.quantity;
            const partialPossible = available > 0 && available < item.quantity;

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
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">
                          {item.productName}
                        </h3>
                        <span className="font-mono text-xs text-slate-400">
                          #{order.orderId.slice(-8)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        From <strong className="text-slate-700">{order.retailerName}</strong> (
                        {order.retailerCity}) · {formatTimestamp(order.createdAt)}
                      </p>
                    </div>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs items-center">
                  <div className="space-y-1">
                    <p className="text-slate-600">
                      Requested:{' '}
                      <strong className="font-mono text-slate-900">
                        {formatQuantity(item.quantity)} {item.unit}
                      </strong>
                    </p>
                    <p className="text-slate-600">
                      Order Value:{' '}
                      <strong className="font-mono text-emerald-700">
                        {formatCurrency(order.totalAmount)}
                      </strong>{' '}
                      ({formatCurrency(item.unitPrice)}/{item.unit})
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-slate-600">
                      Warehouse Available:{' '}
                      <strong
                        className={`font-mono ${
                          sufficient
                            ? 'text-emerald-700'
                            : partialPossible
                            ? 'text-amber-700'
                            : 'text-rose-600'
                        }`}
                      >
                        {formatQuantity(available)} {item.unit}
                      </strong>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600 font-mono">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {order.retailerPhone}
                    </p>
                  </div>

                  <div className="flex items-center justify-start md:justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDecision({ order, mode: 'reject', warehouseItem: inv })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition-colors"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={available <= 0}
                      onClick={() =>
                        setDecision({ order, mode: 'accept', warehouseItem: inv })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {sufficient
                        ? 'Accept / Partial'
                        : partialPossible
                        ? 'Partially Accept'
                        : 'Out of Stock'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ReservationDecisionModal
        open={Boolean(decision)}
        order={decision?.order || null}
        mode={decision?.mode || 'accept'}
        warehouseItem={decision?.warehouseItem || null}
        onClose={() => setDecision(null)}
      />
    </div>
  );
}
