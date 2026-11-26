import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Edit3,
  Eye,
  Loader2,
  PackagePlus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ProductImage } from '../../components/common/ProductImage';
import { StockLevelBadge } from '../../components/common/StatusBadge';
import { ProductFormModal } from '../../components/inventory/ProductFormModal';
import { useToast } from '../../contexts/ToastContext';
import {
  extractFriendlyError,
  formatCurrency,
  formatQuantity,
  formatTimestamp,
} from '../../lib/validation';
import {
  deleteRetailerInventoryProduct,
  recordRetailSaleOrAdjustment,
} from '../../services/inventoryService';
import {
  BusinessProfile,
  InventoryRecord,
  PRODUCT_CATEGORIES,
  Product,
  StockMovement,
} from '../../types/vyapar';

interface RetailerInventoryPageProps {
  business: BusinessProfile;
  inventory: InventoryRecord[];
  catalogProducts: Product[];
  stockMovements: StockMovement[];
  loading: boolean;
  onFindSuppliers: (productName: string) => void;
}

export function RetailerInventoryPage({
  business,
  inventory,
  catalogProducts,
  stockMovements,
  loading,
  onFindSuppliers,
}: RetailerInventoryPageProps) {
  const { showToast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryRecord | null>(null);
  const [detailsItem, setDetailsItem] = useState<InventoryRecord | null>(null);
  const [adjustItem, setAdjustItem] = useState<InventoryRecord | null>(null);
  const [adjustMode, setAdjustMode] = useState<'sale' | 'restock'>('sale');
  const [adjustQty, setAdjustQty] = useState('1');
  const [adjustBusy, setAdjustBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<InventoryRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return inventory.filter((item) => {
      const matchesCat =
        selectedCategory === 'All' || item.category === selectedCategory;
      const matchesSearch =
        !q ||
        item.productName.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [inventory, searchTerm, selectedCategory]);

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem) return;
    const qty = Number(adjustQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Enter a quantity greater than zero', 'error');
      return;
    }

    const delta = adjustMode === 'sale' ? -qty : qty;
    setAdjustBusy(true);
    try {
      await recordRetailSaleOrAdjustment(
        business,
        adjustItem,
        delta,
        adjustMode === 'sale' ? 'retail_sale' : 'manual_adjustment'
      );
      showToast(
        adjustMode === 'sale' ? 'Sale recorded' : 'Stock updated',
        'success',
        `${adjustItem.productName} is now ${formatQuantity(adjustItem.quantityOnHand + delta)} ${adjustItem.unit}.`
      );
      setAdjustItem(null);
    } catch (err) {
      showToast('Could not update stock', 'error', extractFriendlyError(err));
    } finally {
      setAdjustBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await deleteRetailerInventoryProduct(deleteTarget.inventoryId);
      showToast('Product removed', 'success', `${deleteTarget.productName} deleted.`);
      setDeleteTarget(null);
    } catch (err) {
      showToast('Delete failed', 'error', extractFriendlyError(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  const detailMovements = useMemo(() => {
    if (!detailsItem) return [];
    return stockMovements
      .filter((m) => m.productId === detailsItem.productId)
      .slice(0, 10);
  }, [detailsItem, stockMovements]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Shop Inventory</h2>
          <p className="mt-1 text-sm text-slate-600">
            Track current shop stock, record sales, and monitor minimum thresholds.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingItem(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <PackagePlus className="h-4 w-4" />
          Add Product
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <label htmlFor="retailer-inventory-search" className="sr-only">
            Search shop inventory
          </label>
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="retailer-inventory-search"
            name="searchTerm"
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by product name or brand..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="retailer-inventory-category" className="sr-only">
            Filter by category
          </label>
          <select
            id="retailer-inventory-category"
            name="selectedCategory"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
          >
            <option value="All">All Categories</option>
            {PRODUCT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading inventory...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-800">
              {inventory.length === 0
                ? 'Your shop inventory is empty'
                : 'No matching products found'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {inventory.length === 0
                ? 'Add your first product to begin tracking stock levels and receiving low-stock alerts.'
                : 'Try adjusting your search or category filter.'}
            </p>
            {inventory.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setFormOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <PackagePlus className="h-4 w-4" />
                Add First Product
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3 text-right">Current Stock</th>
                  <th className="py-3 px-3 text-right">Min Level</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const isLow = item.quantityOnHand <= item.minimumStock;
                  return (
                    <tr key={item.inventoryId} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ProductImage src={item.imageUrl} alt={item.productName} className="h-10 w-10" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {item.productName}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {item.brand ? `${item.brand} · ` : ''}
                              Unit: {item.unit}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">{item.category}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatQuantity(item.quantityOnHand)} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                        {formatQuantity(item.minimumStock)} {item.unit}
                      </td>
                      <td className="py-3 px-3">
                        <StockLevelBadge
                          quantity={item.quantityOnHand}
                          minimumStock={item.minimumStock}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustItem(item);
                              setAdjustMode('sale');
                              setAdjustQty('1');
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <ArrowDownUp className="h-3.5 w-3.5" />
                            Update Qty
                          </button>
                          {isLow && (
                            <button
                              type="button"
                              onClick={() => onFindSuppliers(item.productName)}
                              className="rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
                            >
                              Find Suppliers
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDetailsItem(item)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={`View details for ${item.productName}`}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItem(item);
                              setFormOpen(true);
                            }}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={`Edit ${item.productName}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label={`Delete ${item.productName}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <ProductFormModal
        open={formOpen}
        business={business}
        catalogProducts={catalogProducts}
        editingItem={editingItem}
        onClose={() => {
          setFormOpen(false);
          setEditingItem(null);
        }}
      />

      {/* Quick Update Quantity / Record Sale Modal */}
      {adjustItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Update Stock · {adjustItem.productName}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-600">
              Current quantity:{' '}
              <span className="font-semibold font-mono tabular-nums text-slate-900">
                {formatQuantity(adjustItem.quantityOnHand)} {adjustItem.unit}
              </span>
            </p>

            <form onSubmit={handleAdjustSubmit} className="mt-4 space-y-4">
              <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setAdjustMode('sale')}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    adjustMode === 'sale'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Record Sale (-)
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustMode('restock')}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    adjustMode === 'restock'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Manual Add (+)
                </button>
              </div>

              <div>
                <label htmlFor="retailer-adjust-quantity" className="block text-xs font-medium text-slate-700 mb-1">
                  Quantity ({adjustItem.unit})
                </label>
                <input
                  id="retailer-adjust-quantity"
                  name="adjustQty"
                  type="number"
                  required
                  min={0.01}
                  max={adjustMode === 'sale' ? adjustItem.quantityOnHand : undefined}
                  step="any"
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustItem(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustBusy}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {adjustBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {adjustMode === 'sale' ? 'Confirm Sale' : 'Add Quantity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Details Modal */}
      {detailsItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <ProductImage
                  src={detailsItem.imageUrl}
                  alt={detailsItem.productName}
                  className="h-14 w-14"
                />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {detailsItem.productName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {detailsItem.brand || 'Unbranded'} · {detailsItem.category}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailsItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-slate-50 p-3.5 border border-slate-100">
              <div>
                <p className="text-[11px] text-slate-500">In Stock</p>
                <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                  {formatQuantity(detailsItem.quantityOnHand)} {detailsItem.unit}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Min Level</p>
                <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                  {formatQuantity(detailsItem.minimumStock)} {detailsItem.unit}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Purchase Price</p>
                <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  {detailsItem.purchasePrice > 0
                    ? formatCurrency(detailsItem.purchasePrice)
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Selling Price</p>
                <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  {detailsItem.sellingPrice > 0
                    ? formatCurrency(detailsItem.sellingPrice)
                    : '—'}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <h4 className="text-xs font-semibold text-slate-700 mb-2">
                Recent Stock Movements
              </h4>
              {detailMovements.length === 0 ? (
                <p className="text-xs text-slate-500">No stock movements recorded yet.</p>
              ) : (
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {detailMovements.map((m) => (
                    <div
                      key={m.movementId}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-slate-800 capitalize">
                          {m.movementType.replace('_', ' ')}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {formatTimestamp(m.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          m.quantityChange >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {m.quantityChange >= 0 ? '+' : ''}
                        {formatQuantity(m.quantityChange)} {m.unit}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Inventory Item"
        description={`Remove "${deleteTarget?.productName}" from your shop inventory? Existing completed order history will remain preserved.`}
        confirmLabel="Delete Product"
        variant="danger"
        busy={deleteBusy}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
