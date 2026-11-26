import { useMemo, useState } from 'react';
import { Edit3, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { ProductImage } from '../../components/common/ProductImage';
import { ListingFormModal } from '../../components/wholesaler/ListingFormModal';
import { useToast } from '../../contexts/ToastContext';
import { extractFriendlyError, formatCurrency, formatQuantity } from '../../lib/validation';
import {
  computeOrderableQuantity,
  deleteWholesalerListing,
  toggleListingPublishedStatus,
} from '../../services/listingService';
import {
  BusinessProfile,
  InventoryRecord,
  WholesalerListing,
} from '../../types/vyapar';

interface ProductListingsPageProps {
  business: BusinessProfile;
  inventory: InventoryRecord[];
  listings: WholesalerListing[];
  loading: boolean;
  onGoToWarehouse: () => void;
}

export function ProductListingsPage({
  business,
  inventory,
  listings,
  loading,
  onGoToWarehouse,
}: ProductListingsPageProps) {
  const { showToast } = useToast();
  const [editingListing, setEditingListing] = useState<WholesalerListing | null>(null);
  const [pickingInventory, setPickingInventory] = useState(false);
  const [selectedWarehouseItem, setSelectedWarehouseItem] = useState<InventoryRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WholesalerListing | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const inventoryByProduct = useMemo(() => {
    const map = new Map<string, InventoryRecord>();
    inventory.forEach((i) => map.set(i.productId, i));
    return map;
  }, [inventory]);

  const unlistedWarehouseItems = useMemo(() => {
    const listedIds = new Set(listings.map((l) => l.productId));
    return inventory.filter((i) => !listedIds.has(i.productId));
  }, [inventory, listings]);

  const handleTogglePublish = async (listing: WholesalerListing) => {
    setBusyId(listing.listingId);
    try {
      await toggleListingPublishedStatus(listing, !listing.isPublished);
      showToast(
        !listing.isPublished ? 'Listing published' : 'Listing unpublished',
        'success',
        `${listing.productName} is now ${!listing.isPublished ? 'visible' : 'hidden'} in the marketplace.`
      );
    } catch (err) {
      showToast('Update failed', 'error', extractFriendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.listingId);
    try {
      await deleteWholesalerListing(deleteTarget);
      showToast('Listing removed', 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast('Cannot delete listing', 'error', extractFriendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Product Listings</h2>
          <p className="mt-1 text-sm text-slate-600">
            Configure wholesale prices, MOQs, and marketplace allocation limits. Orderable qty = min(Limit − Reserved, Warehouse Available).
          </p>
        </div>
        {inventory.length > 0 && unlistedWarehouseItems.length > 0 && (
          <button
            type="button"
            onClick={() => setPickingInventory(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Publish New Listing
          </button>
        )}
      </div>

      {pickingInventory && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-900">
              Select a warehouse product to publish on the marketplace:
            </p>
            <button
              type="button"
              onClick={() => setPickingInventory(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Close
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {unlistedWarehouseItems.map((item) => (
              <button
                key={item.inventoryId}
                type="button"
                onClick={() => {
                  setSelectedWarehouseItem(item);
                  setPickingInventory(false);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-emerald-600"
              >
                {item.productName} ({formatQuantity(item.quantityOnHand - item.reservedQuantity)}{' '}
                {item.unit} avail.)
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading listings...</div>
        ) : listings.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-slate-800">No marketplace listings yet</p>
            <p className="mt-1 text-xs text-slate-500">
              {inventory.length === 0
                ? 'First add products to your Warehouse Inventory, then publish them here.'
                : 'Select any warehouse product to set a wholesale price, MOQ, and publish it.'}
            </p>
            {inventory.length === 0 ? (
              <button
                type="button"
                onClick={onGoToWarehouse}
                className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Go to Warehouse Inventory
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPickingInventory(true)}
                className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Publish First Listing
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-3 text-right">Wholesale Price</th>
                  <th className="py-3 px-3 text-right">Min Order</th>
                  <th className="py-3 px-3 text-right">Listing Limit</th>
                  <th className="py-3 px-3 text-right">Reserved</th>
                  <th className="py-3 px-3 text-right">Orderable Qty</th>
                  <th className="py-3 px-3">Visibility</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {listings.map((listing) => {
                  const warehouseItem = inventoryByProduct.get(listing.productId) || null;
                  const orderable = computeOrderableQuantity(listing);
                  const isBusy = busyId === listing.listingId;
                  return (
                    <tr key={listing.listingId} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ProductImage
                            src={listing.imageUrl}
                            alt={listing.productName}
                            className="h-10 w-10"
                          />
                          <div>
                            <p className="font-semibold text-slate-900">
                              {listing.productName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {listing.brand ? `${listing.brand} · ` : ''}
                              {listing.category}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatCurrency(listing.wholesalePrice)} / {listing.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                        {formatQuantity(listing.minimumOrderQuantity)} {listing.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-700">
                        {formatQuantity(listing.listingQuantityLimit)} {listing.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-amber-700 font-medium">
                        {formatQuantity(listing.reservedQuantity)} {listing.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                        {formatQuantity(orderable)} {listing.unit}
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTogglePublish(listing)}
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
                              Unpublished
                            </>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={!warehouseItem}
                            onClick={() => {
                              setEditingListing(listing);
                              setSelectedWarehouseItem(warehouseItem);
                            }}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={`Edit listing ${listing.productName}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={listing.reservedQuantity > 0 || isBusy}
                            onClick={() => setDeleteTarget(listing)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                            aria-label={`Delete listing ${listing.productName}`}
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

      <ListingFormModal
        open={Boolean(selectedWarehouseItem)}
        business={business}
        warehouseItem={selectedWarehouseItem}
        existingListing={editingListing}
        onClose={() => {
          setSelectedWarehouseItem(null);
          setEditingListing(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Marketplace Listing"
        description={`Remove "${deleteTarget?.productName}" from your marketplace listings? Your warehouse inventory record will not be affected.`}
        confirmLabel="Delete Listing"
        variant="danger"
        busy={Boolean(busyId)}
        onConfirm={() => void handleDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
