import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Building2,
  Database,
  Loader2,
  PackagePlus,
  ShoppingBag,
  Store,
  XCircle,
} from 'lucide-react';
import { AppRoute } from '../../components/common/AppShell';
import { OrderStatusBadge, StockLevelBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatQuantity, formatTimestamp } from '../../lib/validation';
import { InventoryRecord, OrderRecord } from '../../types/vyapar';

interface RetailerDashboardProps {
  inventory: InventoryRecord[];
  orders: OrderRecord[];
  wholesalersCount: number;
  loading: boolean;
  seeding?: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenAddProduct: () => void;
  onFindSuppliers: (productName: string) => void;
  onLoadSampleData: () => void;
}

export function RetailerDashboard({
  inventory,
  orders,
  wholesalersCount,
  loading,
  seeding = false,
  onNavigate,
  onOpenAddProduct,
  onFindSuppliers,
  onLoadSampleData,
}: RetailerDashboardProps) {
  const totalProducts = inventory.length;
  const totalQuantity = inventory.reduce((sum, item) => sum + item.quantityOnHand, 0);
  const outOfStockItems = inventory.filter((item) => item.quantityOnHand <= 0);
  const lowStockItems = inventory.filter(
    (item) => item.quantityOnHand > 0 && item.quantityOnHand <= item.minimumStock
  );
  const alertItems = [...outOfStockItems, ...lowStockItems];
  const pendingOrders = orders.filter((o) => o.status === 'Pending');
  const recentOrders = orders.slice(0, 5);

  const kpis = [
    {
      label: 'Total Products',
      value: formatQuantity(totalProducts),
      icon: Boxes,
      tone: 'text-slate-900',
    },
    {
      label: 'Total Inventory Qty',
      value: formatQuantity(totalQuantity),
      icon: Store,
      tone: 'text-slate-900',
    },
    {
      label: 'Low-Stock Products',
      value: formatQuantity(lowStockItems.length),
      icon: AlertTriangle,
      tone: lowStockItems.length > 0 ? 'text-amber-600' : 'text-slate-900',
    },
    {
      label: 'Out-of-Stock Products',
      value: formatQuantity(outOfStockItems.length),
      icon: XCircle,
      tone: outOfStockItems.length > 0 ? 'text-rose-600' : 'text-slate-900',
    },
    {
      label: 'Pending Orders',
      value: formatQuantity(pendingOrders.length),
      icon: ShoppingBag,
      tone: pendingOrders.length > 0 ? 'text-emerald-700' : 'text-slate-900',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Shop Overview</h2>
          <p className="mt-1 text-sm text-slate-600">
            Monitor live stock levels, catch shortages early, and track wholesale pickup orders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {(inventory.length === 0 || wholesalersCount === 0) && (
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
            onClick={() => onNavigate('marketplace')}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <Building2 className="h-4 w-4" />
            Find Wholesalers
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{kpi.label}</span>
                <Icon className="h-4 w-4 text-slate-400 shrink-0" />
              </div>
              <p className={`mt-2 text-2xl font-bold font-mono tabular-nums ${kpi.tone}`}>
                {loading ? '—' : kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Low-Stock Alerts Panel */}
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Stock Alerts</h3>
              <p className="text-xs text-slate-500">
                Items at or below minimum stock level
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {loading ? (
              <div className="p-6 text-sm text-slate-500">Loading stock alerts...</div>
            ) : alertItems.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-medium text-slate-700">
                  {totalProducts === 0
                    ? 'No inventory items yet'
                    : 'All products are well stocked'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {totalProducts === 0
                    ? 'Add your shop products to start monitoring stock thresholds.'
                    : 'Products falling below their minimum level will appear here automatically.'}
                </p>
              </div>
            ) : (
              alertItems.slice(0, 5).map((item) => (
                <div
                  key={item.inventoryId}
                  className="flex items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {item.productName}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      Stock: {formatQuantity(item.quantityOnHand)} {item.unit} · Min:{' '}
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
                      onClick={() => onFindSuppliers(item.productName)}
                      className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      Find Suppliers
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Orders Panel */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Recent Orders</h3>
              <p className="text-xs text-slate-500">
                Latest self-pickup orders placed with wholesalers
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              All orders
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-6 text-sm text-slate-500">Loading recent orders...</div>
          ) : recentOrders.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-700">No orders placed yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Browse the wholesaler marketplace to compare offers and place your first order.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('marketplace')}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Open Marketplace
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-5">Product</th>
                    <th className="py-2.5 px-3">Wholesaler</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentOrders.map((order) => {
                    const item = order.items[0];
                    return (
                      <tr key={order.orderId} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5">
                          <p className="font-medium text-slate-900">{item.productName}</p>
                          <p className="text-xs text-slate-500">
                            {formatTimestamp(order.createdAt)}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-700">
                          {order.wholesalerName}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-800">
                          {formatQuantity(item.quantity)} {item.unit}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-slate-900">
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
