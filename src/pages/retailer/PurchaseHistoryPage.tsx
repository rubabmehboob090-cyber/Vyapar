import { CheckCircle2, History } from 'lucide-react';
import { OrderStatusBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatQuantity, formatTimestamp } from '../../lib/validation';
import { OrderRecord, StockMovement } from '../../types/vyapar';

interface PurchaseHistoryPageProps {
  orders: OrderRecord[];
  stockMovements: StockMovement[];
  loading: boolean;
}

export function PurchaseHistoryPage({
  orders,
  stockMovements,
  loading,
}: PurchaseHistoryPageProps) {
  const closedOrders = orders.filter(
    (o) =>
      o.status === 'Collected' ||
      o.status === 'Rejected' ||
      o.status === 'Cancelled' ||
      o.status === 'Expired'
  );
  const completedOrders = orders.filter((o) => o.status === 'Collected');
  const totalSpent = completedOrders.reduce((sum, o) => sum + o.totalAmount, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Purchase History & Stock Ledger</h2>
        <p className="mt-1 text-sm text-slate-600">
          Review completed wholesale purchases, closed reservations, and automated inventory movement records.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Completed Pickups</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {completedOrders.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Completed Spend</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {formatCurrency(totalSpent)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Stock Movements Logged</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {stockMovements.length}
          </p>
        </div>
      </div>

      {/* Closed Orders Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Completed & Closed Reservations</h3>
        </div>
        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading purchase history...</div>
        ) : closedOrders.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="h-7 w-7 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-medium text-slate-700">No closed reservations yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Completed, rejected, cancelled, and expired reservations will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Order ID</th>
                  <th className="py-3 px-3">Product</th>
                  <th className="py-3 px-3">Wholesaler</th>
                  <th className="py-3 px-3 text-right">Qty</th>
                  <th className="py-3 px-3 text-right">Total</th>
                  <th className="py-3 px-3">Date</th>
                  <th className="py-3 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {closedOrders.map((order) => {
                  const item = order.items[0];
                  return (
                    <tr key={order.orderId} className="hover:bg-slate-50/60">
                      <td className="py-3 px-5 font-mono text-xs text-slate-500">
                        #{order.orderId.slice(-8)}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        {item.productName}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700">
                        {order.wholesalerName}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                        {formatQuantity(item.quantity)} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatCurrency(order.totalAmount)}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500">
                        {formatTimestamp(order.collectedAt || order.updatedAt)}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <OrderStatusBadge status={order.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Stock Movement Audit Ledger */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">Inventory Stock Movement Ledger</h3>
        </div>
        {stockMovements.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No stock movement records yet.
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
                {stockMovements.map((mov) => (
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
    </div>
  );
}
