import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Database,
  DollarSign,
  Inbox,
  Loader2,
  PackagePlus,
  Truck,
} from 'lucide-react';
import { AppRoute } from '../../components/common/AppShell';
import { PurchaseOrderStatusBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatQuantity, formatTimestamp } from '../../lib/validation';
import {
  DistributorListing,
  InventoryRecord,
  PurchaseOrderRecord,
} from '../../types/vyapar';

interface DistributorDashboardProps {
  inventory: InventoryRecord[];
  listings: DistributorListing[];
  purchaseOrders: PurchaseOrderRecord[];
  loading: boolean;
  seeding?: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenAddProduct: () => void;
  onLoadSampleData: () => void;
}

export function DistributorDashboard({
  inventory,
  listings,
  purchaseOrders,
  loading,
  seeding = false,
  onNavigate,
  onOpenAddProduct,
  onLoadSampleData,
}: DistributorDashboardProps) {
  const totalProducts = inventory.length;
  const publishedCount = listings.filter((l) => l.isPublished).length;
  const totalAvailableUnits = inventory.reduce(
    (sum, item) => sum + Math.max(0, item.quantityOnHand - item.reservedQuantity),
    0
  );
  const inventoryValue = inventory.reduce(
    (sum, item) => sum + item.quantityOnHand * (item.purchasePrice || 0),
    0
  );

  const pendingPOs = purchaseOrders.filter((po) => po.status === 'Pending');
  const activeAcceptedOrDispatched = purchaseOrders.filter(
    (po) => po.status === 'Accepted' || po.status === 'Dispatched'
  );
  const receivedPOs = purchaseOrders.filter((po) => po.status === 'Received');
  const fulfilledRevenue = receivedPOs.reduce((sum, po) => sum + po.receivedTotalAmount, 0);

  const recentPOs = purchaseOrders.slice(0, 6);

  const kpis = [
    {
      label: 'Catalogue Products',
      value: formatQuantity(totalProducts),
      icon: Boxes,
      sub: `${publishedCount} published to wholesalers`,
    },
    {
      label: 'Available Stock',
      value: formatQuantity(totalAvailableUnits),
      icon: PackagePlus,
      sub: 'Across all SKUs',
    },
    {
      label: 'Stock Value (Cost)',
      value: formatCurrency(inventoryValue),
      icon: DollarSign,
      sub: 'On-hand × cost basis',
    },
    {
      label: 'Pending POs',
      value: formatQuantity(pendingPOs.length),
      icon: Inbox,
      sub: `${activeAcceptedOrDispatched.length} accepted / in transit`,
    },
    {
      label: 'Fulfilled Revenue',
      value: formatCurrency(fulfilledRevenue),
      icon: CheckCircle2,
      sub: `${receivedPOs.length} receipt-confirmed PO${receivedPOs.length === 1 ? '' : 's'}`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Distributor Operations Overview</h2>
          <p className="mt-1 text-sm text-slate-600">
            Manage your bulk supply catalogue, pricing, and incoming wholesaler purchase orders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {inventory.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={onLoadSampleData}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap disabled:opacity-60"
            >
              {seeding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Database className="h-4 w-4 text-emerald-600" />
              )}
              {seeding ? 'Loading Sample Data...' : 'Load Sample Data'}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAddProduct}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <PackagePlus className="h-4 w-4" />
            Add Supply Product
          </button>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Truck className="h-4 w-4" />
            Manage Purchase Orders
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                <Icon className="h-4 w-4 text-slate-400 shrink-0" />
              </div>
              <p className="mt-2 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
                {loading ? '—' : kpi.value}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 truncate">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Recent Purchase Orders Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Recent Incoming Purchase Orders
            </h3>
            <p className="text-xs text-slate-500">
              Accept, dispatch, and track bulk replenishment orders from wholesalers
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
          >
            View All POs
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading purchase orders...</div>
        ) : recentPOs.length === 0 ? (
          <div className="p-10 text-center">
            <ClipboardList className="h-7 w-7 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-semibold text-slate-800">
              No incoming purchase orders yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Publish products in your Distributor Catalogue so wholesalers can place bulk orders.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">PO #</th>
                  <th className="py-3 px-3">Wholesaler</th>
                  <th className="py-3 px-3">Product</th>
                  <th className="py-3 px-3 text-right">Qty</th>
                  <th className="py-3 px-3 text-right">Total</th>
                  <th className="py-3 px-5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentPOs.map((po) => {
                  const item = po.items[0];
                  return (
                    <tr key={po.purchaseOrderId} className="hover:bg-slate-50/60">
                      <td className="py-3 px-5">
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          #{po.purchaseOrderId.slice(-8)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatTimestamp(po.createdAt)}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-xs font-semibold text-slate-900">
                          {po.wholesalerName}
                        </p>
                        <p className="text-[11px] text-slate-500">{po.wholesalerCity}</p>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900">
                        {item.productName}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                        {formatQuantity(item.quantity)} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatCurrency(po.totalAmount)}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <PurchaseOrderStatusBadge status={po.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
