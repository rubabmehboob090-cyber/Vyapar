import { AlertTriangle, CheckCircle2, Store } from 'lucide-react';
import { StockLevelBadge } from '../../components/common/StatusBadge';
import { formatQuantity } from '../../lib/validation';
import { InventoryRecord } from '../../types/vyapar';

interface StockAlertsPageProps {
  inventory: InventoryRecord[];
  loading: boolean;
  onFindSuppliers: (productName: string) => void;
}

export function StockAlertsPage({
  inventory,
  loading,
  onFindSuppliers,
}: StockAlertsPageProps) {
  const outOfStock = inventory.filter((item) => item.quantityOnHand <= 0);
  const lowStock = inventory.filter(
    (item) => item.quantityOnHand > 0 && item.quantityOnHand <= item.minimumStock
  );
  const allAlerts = [...outOfStock, ...lowStock];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Automatic Stock Alerts</h2>
        <p className="mt-1 text-sm text-slate-600">
          Products whose current quantity is at or below your minimum stock threshold appear here automatically.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Active Alerts</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {allAlerts.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Low Stock</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-600">
            {lowStock.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Out of Stock</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-rose-600">
            {outOfStock.length}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Checking stock thresholds...</div>
        ) : allAlerts.length === 0 ? (
          <div className="p-10 text-center">
            <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
            <p className="mt-3 text-sm font-semibold text-slate-900">
              No low-stock or out-of-stock alerts
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {inventory.length === 0
                ? 'Add products in My Inventory to activate automatic stock monitoring.'
                : 'Every tracked product in your shop is above its minimum stock level.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Product Name</th>
                  <th className="py-3 px-4 text-right">Current Quantity</th>
                  <th className="py-3 px-4 text-right">Minimum Stock Level</th>
                  <th className="py-3 px-4">Alert Status</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {allAlerts.map((item) => (
                  <tr key={item.inventoryId} className="hover:bg-slate-50/60">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-2.5">
                        <AlertTriangle
                          className={`h-4 w-4 shrink-0 ${
                            item.quantityOnHand <= 0 ? 'text-rose-600' : 'text-amber-600'
                          }`}
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{item.productName}</p>
                          <p className="text-xs text-slate-500">
                            {item.brand ? `${item.brand} · ` : ''}
                            {item.category}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatQuantity(item.quantityOnHand)} {item.unit}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatQuantity(item.minimumStock)} {item.unit}
                    </td>
                    <td className="py-3.5 px-4">
                      <StockLevelBadge
                        quantity={item.quantityOnHand}
                        minimumStock={item.minimumStock}
                      />
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onFindSuppliers(item.productName)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
                      >
                        <Store className="h-3.5 w-3.5" />
                        Find Suppliers
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
