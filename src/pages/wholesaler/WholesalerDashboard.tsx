import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Database,
  DollarSign,
  Inbox,
  Loader2,
  PackagePlus,
  ShoppingCart,
  Tag,
  TrendingUp,
  Truck,
  Warehouse,
} from 'lucide-react';
import { AppRoute } from '../../components/common/AppShell';
import { OrderStatusBadge, StockLevelBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatQuantity, formatTimestamp } from '../../lib/validation';
import {
  InventoryRecord,
  OrderRecord,
  PurchaseOrderRecord,
  WholesalerListing,
} from '../../types/vyapar';

interface WholesalerDashboardProps {
  inventory: InventoryRecord[];
  listings: WholesalerListing[];
  orders: OrderRecord[];
  purchaseOrders?: PurchaseOrderRecord[];
  loading: boolean;
  seeding?: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenAddProduct: () => void;
  onReplenish?: (productName: string) => void;
  onLoadSampleData: () => void;
}

export function WholesalerDashboard({
  inventory,
  listings,
  orders,
  purchaseOrders = [],
  loading,
  seeding = false,
  onNavigate,
  onOpenAddProduct,
  onReplenish,
  onLoadSampleData,
}: WholesalerDashboardProps) {
  const totalProducts = inventory.length;
  const inventoryCostValue = inventory.reduce(
    (sum, item) => sum + item.quantityOnHand * (item.purchasePrice || 0),
    0
  );
  const lowStockItems = inventory.filter(
    (item) =>
      item.quantityOnHand <= 0 ||
      (item.minimumStock > 0 && item.quantityOnHand <= item.minimumStock)
  );
  const publishedListings = listings.filter((l) => l.isPublished).length;

  const pendingOrders = orders.filter((o) => o.status === 'Pending');
  const completedOrders = orders.filter((o) => o.status === 'Collected');
  const totalSalesRevenue = completedOrders.reduce((sum, o) => sum + o.totalAmount, 0);

  // Compute Gross Profit strictly from completed sales that carry verified unitCostAtSale/costTotal
  const salesWithCost = completedOrders.filter(
    (o) => typeof o.costTotal === 'number' && typeof o.grossProfit === 'number'
  );
  const grossProfitTotal = salesWithCost.reduce((sum, o) => sum + (o.grossProfit || 0), 0);
  const revenueWithCostBasis = salesWithCost.reduce((sum, o) => sum + o.totalAmount, 0);

  const receivedPOs = purchaseOrders.filter((po) => po.status === 'Received');
  const totalPurchaseSpend = receivedPOs.reduce((sum, po) => sum + po.receivedTotalAmount, 0);
  const activePOsCount = purchaseOrders.filter(
    (po) => po.status === 'Pending' || po.status === 'Accepted' || po.status === 'Dispatched'
  ).length;
  const dispatchedPOsCount = purchaseOrders.filter((po) => po.status === 'Dispatched').length;

  const recentIncoming = orders.slice(0, 6);

  const kpis = [
    {
      label: 'Total Products',
      value: formatQuantity(totalProducts),
      icon: Warehouse,
      sub: `${publishedListings} published`,
    },
    {
      label: 'Inventory Value (Cost)',
      value: formatCurrency(inventoryCostValue),
      icon: DollarSign,
      sub: 'On-hand × purchase cost',
    },
    {
      label: 'Low-Stock Products',
      value: formatQuantity(lowStockItems.length),
      icon: AlertTriangle,
      sub: lowStockItems.length > 0 ? 'Needs distributor restock' : 'All above threshold',
    },
    {
      label: 'Pending Reservations',
      value: formatQuantity(pendingOrders.length),
      icon: Inbox,
      sub: 'Awaiting review',
    },
    {
      label: 'Completed Sales',
      value: formatQuantity(completedOrders.length),
      icon: CheckCircle2,
      sub: formatCurrency(totalSalesRevenue),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Wholesaler Business Overview</h2>
          <p className="mt-1 text-sm text-slate-600">
            Manage warehouse stock, retailer reservations, sales revenue, gross profit, and distributor purchase orders.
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
            Add Product
          </button>
          <button
            type="button"
            onClick={() => onNavigate('distributors')}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Truck className="h-4 w-4" />
            Order from Distributors
          </button>
        </div>
      </div>

      {/* Primary KPI Cards */}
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

      {/* Financial & Replenishment Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Sales Summary
            </h3>
            <ClipboardList className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {loading ? '—' : formatCurrency(totalSalesRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {completedOrders.length} completed retailer pickup{completedOrders.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Purchase Summary
            </h3>
            <ShoppingCart className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {loading ? '—' : formatCurrency(totalPurchaseSpend)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {receivedPOs.length} received PO{receivedPOs.length === 1 ? '' : 's'} · {activePOsCount} open
            {dispatchedPOsCount > 0 ? ` (${dispatchedPOsCount} dispatched awaiting receipt)` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Gross Profit (Revenue − COGS)
            </h3>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {loading
              ? '—'
              : salesWithCost.length > 0
              ? formatCurrency(grossProfitTotal)
              : 'No costed sales yet'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {salesWithCost.length > 0
              ? `Based on ${salesWithCost.length} costed sale${salesWithCost.length === 1 ? '' : 's'} (${formatCurrency(revenueWithCostBasis)} revenue). Excludes operating expenses.`
              : 'Complete pickups on products with purchase cost recorded to calculate gross profit.'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Warehouse Low-Stock Alerts */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Warehouse Low-Stock Alerts</h3>
              <p className="text-xs text-slate-500">
                Items at or below configured minimum stock
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('warehouse')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Warehouse
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {loading ? (
              <div className="p-6 text-sm text-slate-500">Checking thresholds...</div>
            ) : lowStockItems.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-slate-700">
                  {totalProducts === 0
                    ? 'No warehouse products yet'
                    : 'All warehouse stock above minimum thresholds'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {totalProducts === 0
                    ? 'Add warehouse products or load sample data to begin.'
                    : 'Items falling at or below minimumStock will trigger alerts here.'}
                </p>
              </div>
            ) : (
              lowStockItems.slice(0, 5).map((item) => (
                <div
                  key={item.inventoryId}
                  className="flex items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {item.productName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      On Hand: {formatQuantity(item.quantityOnHand)} {item.unit} · Min:{' '}
                      {formatQuantity(item.minimumStock)} {item.unit}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StockLevelBadge
                      quantity={item.quantityOnHand}
                      minimumStock={item.minimumStock}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onReplenish
                          ? onReplenish(item.productName)
                          : onNavigate('distributors')
                      }
                      className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      Replenish
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Incoming Orders */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Recent Retailer Reservations</h3>
              <p className="text-xs text-slate-500">
                Latest reservation requests requiring review or pickup handover
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Manage All
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading incoming reservations...</div>
          ) : recentIncoming.length === 0 ? (
            <div className="p-10 text-center">
              <Tag className="h-7 w-7 text-slate-300 mx-auto" />
              <p className="mt-2 text-sm font-semibold text-slate-800">No reservations yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Publish marketplace offers from your warehouse inventory so retailers can place reservations.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-5">Order</th>
                    <th className="py-3 px-3">Retailer</th>
                    <th className="py-3 px-3">Product</th>
                    <th className="py-3 px-3 text-right">Qty</th>
                    <th className="py-3 px-3 text-right">Total</th>
                    <th className="py-3 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentIncoming.map((order) => {
                    const item = order.items[0];
                    return (
                      <tr key={order.orderId} className="hover:bg-slate-50/60">
                        <td className="py-3 px-5">
                          <p className="font-mono text-xs font-semibold text-slate-900">
                            #{order.orderId.slice(-8)}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {formatTimestamp(order.createdAt)}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="text-xs font-semibold text-slate-900">
                            {order.retailerName}
                          </p>
                          <p className="text-[11px] text-slate-500">{order.retailerCity}</p>
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-900">
                          {item.productName}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                          {formatQuantity(item.quantity)} {item.unit}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatCurrency(order.totalAmount)}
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
      </div>
    </div>
  );
}
