import { useMemo, useState } from 'react';
import { AlertTriangle, Edit3, Eye, PackagePlus, Search, Tag, Truck, X } from 'lucide-react';
import { ProductImage } from '../../components/common/ProductImage';
import { StockLevelBadge } from '../../components/common/StatusBadge';
import { ProductFormModal } from '../../components/inventory/ProductFormModal';
import { ListingFormModal } from '../../components/wholesaler/ListingFormModal';
import { formatCurrency, formatQuantity, formatTimestamp } from '../../lib/validation';
import {
  BusinessProfile,
  InventoryRecord,
  PRODUCT_CATEGORIES,
  Product,
  StockMovement,
  WholesalerListing,
} from '../../types/vyapar';

interface WarehouseInventoryPageProps {
  business: BusinessProfile;
  inventory: InventoryRecord[];
  catalogProducts: Product[];
  listings: WholesalerListing[];
  stockMovements: StockMovement[];
  loading: boolean;
  onReplenish?: (productName: string) => void;
}

export function WarehouseInventoryPage({
  business,
  inventory,
  catalogProducts,
  listings,
  stockMovements,
  loading,
  onReplenish,
}: WarehouseInventoryPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stockFilter, setStockFilter] = useState<'all' | 'low'>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryRecord | null>(null);
  const [detailsItem, setDetailsItem] = useState<InventoryRecord | null>(null);
  const [listingItem, setListingItem] = useState<InventoryRecord | null>(null);

  const listingByProductId = useMemo(() => {
    const map = new Map<string, WholesalerListing>();
    listings.forEach((l) => map.set(l.productId, l));
    return map;
  }, [listings]);

  const lowStockCount = useMemo(
    () =>
      inventory.filter(
        (i) => i.quantityOnHand <= 0 || (i.minimumStock > 0 && i.quantityOnHand <= i.minimumStock)
      ).length,
    [inventory]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      const matchesCat =
        categoryFilter === 'All' || item.category === categoryFilter;
      const matchesLow =
        stockFilter === 'all' ||
        item.quantityOnHand <= 0 ||
        (item.minimumStock > 0 && item.quantityOnHand <= item.minimumStock);
      const matchesSearch =
        !q ||
        item.productName.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q);
      return matchesCat && matchesLow && matchesSearch;
    });
  }, [inventory, search, categoryFilter, stockFilter]);

  const detailMovements = useMemo(() => {
    if (!detailsItem) return [];
    return stockMovements
      .filter((m) => m.productId === detailsItem.productId)
      .slice(0, 12);
  }, [detailsItem, stockMovements]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Warehouse Inventory</h2>
          <p className="mt-1 text-sm text-slate-600">
            Track physical quantities, allocated reservations, minimum thresholds, and cost basis. Available = Physical − Reserved.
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
          Add Warehouse Product
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <label htmlFor="warehouse-inventory-search" className="sr-only">
            Search warehouse products
          </label>
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="warehouse-inventory-search"
            name="search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search warehouse products or brands..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="warehouse-inventory-category" className="sr-only">
            Filter warehouse products by category
          </label>
          <select
            id="warehouse-inventory-category"
            name="categoryFilter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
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
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setStockFilter('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              stockFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({inventory.length})
          </button>
          <button
            type="button"
            onClick={() => setStockFilter('low')}
            className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              stockFilter === 'low'
                ? 'bg-white text-amber-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            Low Stock ({lowStockCount})
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading warehouse inventory...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-800">
              {inventory.length === 0
                ? 'Your warehouse inventory is empty'
                : 'No matching warehouse products found'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {inventory.length === 0
                ? 'Add products to your warehouse before publishing offers to the marketplace.'
                : 'Try adjusting your search, category, or stock filter.'}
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
                  <th className="py-3 px-3 text-right">Physical</th>
                  <th className="py-3 px-3 text-right">Reserved</th>
                  <th className="py-3 px-3 text-right">Available</th>
                  <th className="py-3 px-3 text-right">Min Threshold</th>
                  <th className="py-3 px-3 text-right">Unit Cost</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const available = Math.max(0, item.quantityOnHand - item.reservedQuantity);
                  const existingListing = listingByProductId.get(item.productId);
                  const isLow =
                    item.quantityOnHand <= 0 ||
                    (item.minimumStock > 0 && item.quantityOnHand <= item.minimumStock);
                  return (
                    <tr key={item.inventoryId} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ProductImage
                            src={item.imageUrl}
                            alt={item.productName}
                            className="h-10 w-10"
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
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatQuantity(item.quantityOnHand)} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700 font-medium">
                        {formatQuantity(item.reservedQuantity)} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                        {formatQuantity(available)} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                        {formatQuantity(item.minimumStock)} {item.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                        {item.purchasePrice > 0 ? formatCurrency(item.purchasePrice) : '—'}
                      </td>
                      <td className="py-3 px-3">
                        <StockLevelBadge
                          quantity={item.quantityOnHand}
                          minimumStock={item.minimumStock}
                        />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {isLow && onReplenish && (
                            <button
                              type="button"
                              onClick={() => onReplenish(item.productName)}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 whitespace-nowrap"
                            >
                              <Truck className="h-3.5 w-3.5" />
                              Replenish
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setListingItem(item)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
                          >
                            <Tag className="h-3.5 w-3.5" />
                            {existingListing ? 'Edit Listing' : 'Publish'}
                          </button>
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

      <ListingFormModal
        open={Boolean(listingItem)}
        business={business}
        warehouseItem={listingItem}
        existingListing={
          listingItem ? listingByProductId.get(listingItem.productId) || null : null
        }
        onClose={() => setListingItem(null)}
      />

      {detailsItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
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
                aria-label="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-slate-50 p-3.5 border border-slate-100">
              <div>
                <p className="text-[11px] text-slate-500">Physical Qty</p>
                <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                  {formatQuantity(detailsItem.quantityOnHand)} {detailsItem.unit}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Reserved</p>
                <p className="text-sm font-bold font-mono tabular-nums text-amber-700">
                  {formatQuantity(detailsItem.reservedQuantity)} {detailsItem.unit}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Available</p>
                <p className="text-sm font-bold font-mono tabular-nums text-emerald-700">
                  {formatQuantity(
                    Math.max(0, detailsItem.quantityOnHand - detailsItem.reservedQuantity)
                  )}{' '}
                  {detailsItem.unit}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">Purchase Cost</p>
                <p className="text-sm font-semibold font-mono tabular-nums text-slate-900">
                  {detailsItem.purchasePrice > 0
                    ? formatCurrency(detailsItem.purchasePrice)
                    : '—'}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <h4 className="text-xs font-semibold text-slate-700 mb-2">
                Warehouse Stock Movements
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
                          {m.movementType.replace(/_/g, ' ')}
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
    </div>
  );
}
