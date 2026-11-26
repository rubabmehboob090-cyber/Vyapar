import React, { useMemo, useState } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  PackagePlus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ProductImage } from '../../components/common/ProductImage';
import { StockLevelBadge } from '../../components/common/StatusBadge';
import { ProductFormModal } from '../../components/inventory/ProductFormModal';
import { useToast } from '../../contexts/ToastContext';
import { extractFriendlyError, formatCurrency, formatQuantity } from '../../lib/validation';
import {
  deleteDistributorProduct,
  toggleDistributorListingPublished,
  upsertDistributorListing,
} from '../../services/distributorService';
import {
  BusinessProfile,
  DistributorListing,
  InventoryRecord,
  PRODUCT_CATEGORIES,
  Product,
} from '../../types/vyapar';

interface DistributorCatalogPageProps {
  business: BusinessProfile;
  inventory: InventoryRecord[];
  catalogProducts: Product[];
  listings: DistributorListing[];
  loading: boolean;
}

export function DistributorCatalogPage({
  business,
  inventory,
  catalogProducts,
  listings,
  loading,
}: DistributorCatalogPageProps) {
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingInventory, setEditingInventory] = useState<InventoryRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    item: InventoryRecord;
    listing?: DistributorListing;
  } | null>(null);

  const [configItem, setConfigItem] = useState<InventoryRecord | null>(null);
  const [distPrice, setDistPrice] = useState('0');
  const [distMoq, setDistMoq] = useState('10');
  const [distPublished, setDistPublished] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  const listingByProductId = useMemo(() => {
    const map = new Map<string, DistributorListing>();
    listings.forEach((l) => map.set(l.productId, l));
    return map;
  }, [listings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      const matchesCat = categoryFilter === 'All' || item.category === categoryFilter;
      const matchesSearch =
        !q ||
        item.productName.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [inventory, search, categoryFilter]);

  const openListingConfig = (item: InventoryRecord) => {
    const existing = listingByProductId.get(item.productId);
    setConfigItem(item);
    setDistPrice(
      String(existing?.distributorPrice || item.sellingPrice || Math.round((item.purchasePrice || 100) * 1.1))
    );
    setDistMoq(String(existing?.minimumOrderQuantity || 10));
    setDistPublished(existing ? existing.isPublished : true);
    setConfigError(null);
  };

  const handleSaveListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configItem) return;
    setConfigError(null);

    const priceNum = Number(distPrice);
    const moqNum = Number(distMoq);

    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setConfigError('Distributor supply price must be greater than zero.');
      return;
    }
    if (!Number.isFinite(moqNum) || moqNum < 1) {
      setConfigError('Minimum order quantity must be at least 1.');
      return;
    }

    setSavingConfig(true);
    try {
      await upsertDistributorListing({
        business,
        inventoryItem: configItem,
        distributorPrice: priceNum,
        minimumOrderQuantity: moqNum,
        isPublished: distPublished,
      });
      showToast(
        'Catalogue listing saved',
        'success',
        `${configItem.productName} updated at ${formatCurrency(priceNum)} / ${configItem.unit}.`
      );
      setConfigItem(null);
    } catch (err) {
      setConfigError(extractFriendlyError(err));
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTogglePublished = async (listing: DistributorListing) => {
    setBusyId(listing.listingId);
    try {
      await toggleDistributorListingPublished(listing, !listing.isPublished);
      showToast(
        !listing.isPublished ? 'Listing published' : 'Listing hidden',
        'success',
        `${listing.productName} is now ${!listing.isPublished ? 'visible to' : 'hidden from'} wholesalers.`
      );
    } catch (err) {
      showToast('Update failed', 'error', extractFriendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.item.inventoryId);
    try {
      await deleteDistributorProduct(deleteTarget.item, deleteTarget.listing);
      showToast('Product removed from distributor catalogue', 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast('Cannot delete product', 'error', extractFriendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Distributor Product Catalogue</h2>
          <p className="mt-1 text-sm text-slate-600">
            Add bulk supply products, adjust stock quantities, configure wholesale supply prices, and control listing visibility.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingInventory(null);
            setProductModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <PackagePlus className="h-4 w-4" />
          Add Supply Product
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <label htmlFor="distributor-catalog-search" className="sr-only">
            Search distributor products
          </label>
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="distributor-catalog-search"
            name="search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search distributor SKUs or brands..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="distributor-catalog-category" className="sr-only">
            Filter distributor products by category
          </label>
          <select
            id="distributor-catalog-category"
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
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading distributor catalogue...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-800">
              {inventory.length === 0
                ? 'Your distributor catalogue is empty'
                : 'No matching products found'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {inventory.length === 0
                ? 'Add bulk products to make them available for wholesaler purchase orders.'
                : 'Try adjusting your search or category filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-3 text-right">Physical</th>
                  <th className="py-3 px-3 text-right">Reserved (POs)</th>
                  <th className="py-3 px-3 text-right">Available</th>
                  <th className="py-3 px-3 text-right">Supply Price</th>
                  <th className="py-3 px-3 text-right">MOQ</th>
                  <th className="py-3 px-3">Stock</th>
                  <th className="py-3 px-3">Catalogue</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const listing = listingByProductId.get(item.productId);
                  const available = Math.max(0, item.quantityOnHand - item.reservedQuantity);
                  const isBusy =
                    busyId === item.inventoryId || (listing && busyId === listing.listingId);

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
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {listing
                          ? formatCurrency(listing.distributorPrice)
                          : item.sellingPrice > 0
                          ? formatCurrency(item.sellingPrice)
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                        {listing ? `${formatQuantity(listing.minimumOrderQuantity)} ${item.unit}` : '—'}
                      </td>
                      <td className="py-3 px-3">
                        <StockLevelBadge
                          quantity={available}
                          minimumStock={item.minimumStock}
                        />
                      </td>
                      <td className="py-3 px-3">
                        {listing ? (
                          <button
                            type="button"
                            disabled={Boolean(isBusy)}
                            onClick={() => void handleTogglePublished(listing)}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                              listing.isPublished
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {listing.isPublished ? (
                              <>
                                <Eye className="h-3.5 w-3.5 text-emerald-600" />
                                Published
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5 text-slate-500" />
                                Hidden
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Not published</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openListingConfig(item)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
                          >
                            <Tag className="h-3.5 w-3.5" />
                            {listing ? 'Price & MOQ' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingInventory(item);
                              setProductModalOpen(true);
                            }}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={`Edit stock for ${item.productName}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={item.reservedQuantity > 0 || Boolean(isBusy)}
                            onClick={() => setDeleteTarget({ item, listing })}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                            aria-label={`Remove ${item.productName}`}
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

      <ProductFormModal
        open={productModalOpen}
        business={business}
        catalogProducts={catalogProducts}
        editingItem={editingInventory}
        onClose={() => {
          setProductModalOpen(false);
          setEditingInventory(null);
        }}
      />

      {/* Configure Distributor Listing Price & MOQ Modal */}
      {configItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dist-listing-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 id="dist-listing-modal-title" className="text-base font-bold text-slate-900">
                  Configure Supply Listing
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {configItem.productName} ({formatQuantity(Math.max(0, configItem.quantityOnHand - configItem.reservedQuantity))}{' '}
                  {configItem.unit} available)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfigItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close listing modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveListing} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="dist-listing-price"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Distributor Supply Price per {configItem.unit} (Rs.)
                </label>
                <input
                  id="dist-listing-price"
                  name="distributorPrice"
                  type="number"
                  required
                  min={1}
                  step="any"
                  value={distPrice}
                  onChange={(e) => setDistPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="dist-listing-moq"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Minimum Order Quantity ({configItem.unit})
                </label>
                <input
                  id="dist-listing-moq"
                  name="minimumOrderQuantity"
                  type="number"
                  required
                  min={1}
                  step="1"
                  value={distMoq}
                  onChange={(e) => setDistMoq(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <input
                  id="dist-listing-published"
                  name="isPublished"
                  type="checkbox"
                  checked={distPublished}
                  onChange={(e) => setDistPublished(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <label
                  htmlFor="dist-listing-published"
                  className="text-xs font-medium text-slate-700"
                >
                  Publish listing to registered wholesalers
                </label>
              </div>

              {configError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  {configError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => setConfigItem(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {savingConfig && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Listing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Catalogue Product"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.item.productName}" from your distributor stock and catalogue?`
            : ''
        }
        confirmLabel="Remove Product"
        variant="danger"
        busy={Boolean(busyId)}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
