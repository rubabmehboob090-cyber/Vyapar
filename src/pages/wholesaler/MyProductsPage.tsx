import { useMemo, useState } from 'react';
import { Edit3, Eye, EyeOff, PackagePlus, Search, Tag } from 'lucide-react';
import { ProductImage } from '../../components/common/ProductImage';
import { StockLevelBadge } from '../../components/common/StatusBadge';
import { ProductFormModal } from '../../components/inventory/ProductFormModal';
import { ListingFormModal } from '../../components/wholesaler/ListingFormModal';
import { useToast } from '../../contexts/ToastContext';
import { extractFriendlyError, formatCurrency, formatQuantity } from '../../lib/validation';
import { toggleListingPublishedStatus } from '../../services/listingService';
import {
  BusinessProfile,
  InventoryRecord,
  Product,
  WholesalerListing,
} from '../../types/vyapar';

interface MyProductsPageProps {
  business: BusinessProfile;
  inventory: InventoryRecord[];
  catalogProducts: Product[];
  listings: WholesalerListing[];
  loading: boolean;
}

export function MyProductsPage({
  business,
  inventory,
  catalogProducts,
  listings,
  loading,
}: MyProductsPageProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryRecord | null>(null);
  const [listingItem, setListingItem] = useState<InventoryRecord | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const listingByProductId = useMemo(() => {
    const map = new Map<string, WholesalerListing>();
    listings.forEach((l) => map.set(l.productId, l));
    return map;
  }, [listings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return inventory;
    return inventory.filter(
      (i) =>
        i.productName.toLowerCase().includes(q) ||
        i.brand.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }, [inventory, search]);

  const handleToggleAvailability = async (listing: WholesalerListing) => {
    setTogglingId(listing.listingId);
    try {
      await toggleListingPublishedStatus(listing, !listing.isPublished);
      showToast(
        !listing.isPublished ? 'Marked available to retailers' : 'Marked unavailable to retailers',
        'success'
      );
    } catch (err) {
      showToast('Update failed', 'error', extractFriendlyError(err));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">My Products</h2>
          <p className="mt-1 text-sm text-slate-600">
            Manage costs, selling prices, stock thresholds, and retailer marketplace availability.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingItem(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <PackagePlus className="h-4 w-4" />
          Add Product
        </button>
      </div>

      <div className="relative max-w-md">
        <label htmlFor="wholesaler-my-products-search" className="sr-only">
          Search your products
        </label>
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="wholesaler-my-products-search"
          name="search"
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search your products..."
          className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-slate-900 focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading products...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">No products added yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Add products to your warehouse catalog to configure costs, thresholds, and wholesale pricing.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const listing = listingByProductId.get(item.productId);
            const available = Math.max(0, item.quantityOnHand - item.reservedQuantity);
            return (
              <div
                key={item.inventoryId}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <ProductImage
                    src={item.imageUrl}
                    alt={item.productName}
                    className="h-14 w-14"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900 truncate">
                        {item.productName}
                      </h3>
                      <StockLevelBadge
                        quantity={item.quantityOnHand}
                        minimumStock={item.minimumStock}
                      />
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {item.brand ? `${item.brand} · ` : ''}
                      {item.category}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                      <span>
                        Avail:{' '}
                        <strong className="font-mono text-slate-900">
                          {formatQuantity(available)} {item.unit}
                        </strong>
                      </span>
                      <span>
                        Min:{' '}
                        <strong className="font-mono text-slate-700">
                          {formatQuantity(item.minimumStock)} {item.unit}
                        </strong>
                      </span>
                      {item.purchasePrice > 0 && (
                        <span>
                          Cost:{' '}
                          <strong className="font-mono text-slate-700">
                            {formatCurrency(item.purchasePrice)}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-xs">
                  {listing ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600">
                        {listing.isPublished ? 'Available to Retailers' : 'Unavailable'} ·{' '}
                        <strong className="font-mono text-slate-900">
                          {formatCurrency(listing.wholesalePrice)}/{listing.unit}
                        </strong>
                      </span>
                      <button
                        type="button"
                        disabled={togglingId === listing.listingId}
                        onClick={() => void handleToggleAvailability(listing)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 disabled:opacity-50"
                      >
                        {listing.isPublished ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            Show
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <span className="text-slate-500">
                      Not yet published on retailer marketplace
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(item);
                      setFormOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Product
                  </button>
                  <button
                    type="button"
                    onClick={() => setListingItem(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Tag className="h-3.5 w-3.5" />
                    {listing ? 'Configure Offer' : 'Publish Offer'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
    </div>
  );
}
