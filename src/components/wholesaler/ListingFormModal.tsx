import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { extractFriendlyError, formatQuantity } from '../../lib/validation';
import { upsertWholesalerListing } from '../../services/listingService';
import {
  BusinessProfile,
  InventoryRecord,
  WholesalerListing,
} from '../../types/vyapar';

interface ListingFormModalProps {
  open: boolean;
  business: BusinessProfile;
  warehouseItem: InventoryRecord | null;
  existingListing?: WholesalerListing | null;
  onClose: () => void;
}

export function ListingFormModal({
  open,
  business,
  warehouseItem,
  existingListing,
  onClose,
}: ListingFormModalProps) {
  const { showToast } = useToast();
  const [wholesalePrice, setWholesalePrice] = useState('5000');
  const [minimumOrderQuantity, setMinimumOrderQuantity] = useState('5');
  const [listingQuantityLimit, setListingQuantityLimit] = useState('50');
  const [isPublished, setIsPublished] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !warehouseItem) return;
    setErrorMsg(null);
    if (existingListing) {
      setWholesalePrice(String(existingListing.wholesalePrice));
      setMinimumOrderQuantity(String(existingListing.minimumOrderQuantity));
      setListingQuantityLimit(String(existingListing.listingQuantityLimit));
      setIsPublished(existingListing.isPublished);
    } else {
      const available = Math.max(
        0,
        warehouseItem.quantityOnHand - warehouseItem.reservedQuantity
      );
      setWholesalePrice(
        warehouseItem.purchasePrice > 0 ? String(warehouseItem.purchasePrice) : '5000'
      );
      setMinimumOrderQuantity('5');
      setListingQuantityLimit(String(available > 0 ? available : 0));
      setIsPublished(true);
    }
  }, [open, warehouseItem, existingListing]);

  if (!open || !warehouseItem) return null;

  const warehouseAvailable = Math.max(
    0,
    warehouseItem.quantityOnHand - warehouseItem.reservedQuantity
  );
  const currentReserved = existingListing?.reservedQuantity || 0;
  const parsedLimit = Number(listingQuantityLimit) || 0;
  const orderablePreview = Math.max(
    0,
    Math.min(parsedLimit - currentReserved, warehouseAvailable)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const priceNum = Number(wholesalePrice);
    const moqNum = Number(minimumOrderQuantity);
    const limitNum = Number(listingQuantityLimit);

    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setErrorMsg('Wholesale price must be greater than zero.');
      return;
    }
    if (!Number.isFinite(moqNum) || moqNum < 1) {
      setErrorMsg('Minimum order quantity must be at least 1.');
      return;
    }
    if (!Number.isFinite(limitNum) || limitNum < currentReserved) {
      setErrorMsg(
        `Listing quantity limit cannot be lower than current reserved stock (${currentReserved}).`
      );
      return;
    }

    setBusy(true);
    try {
      await upsertWholesalerListing({
        business,
        warehouseItem,
        wholesalePrice: priceNum,
        minimumOrderQuantity: moqNum,
        listingQuantityLimit: limitNum,
        isPublished,
      });
      showToast(
        isPublished ? 'Listing published to marketplace' : 'Listing saved as draft',
        'success',
        `${warehouseItem.productName} · Orderable: ${orderablePreview} ${warehouseItem.unit}`
      );
      onClose();
    } catch (err) {
      setErrorMsg(extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {existingListing ? 'Edit Marketplace Listing' : 'Publish Product Listing'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {warehouseItem.productName} ({warehouseItem.unit})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 border border-slate-100 text-xs">
            <div>
              <p className="text-slate-500">Physical Stock</p>
              <p className="font-bold font-mono tabular-nums text-slate-900">
                {formatQuantity(warehouseItem.quantityOnHand)} {warehouseItem.unit}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Warehouse Avail.</p>
              <p className="font-bold font-mono tabular-nums text-emerald-700">
                {formatQuantity(warehouseAvailable)} {warehouseItem.unit}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Orderable Qty</p>
              <p className="font-bold font-mono tabular-nums text-slate-900">
                {formatQuantity(orderablePreview)} {warehouseItem.unit}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="listing-wholesale-price" className="block text-xs font-medium text-slate-700 mb-1">
                Wholesale Price (Rs. / {warehouseItem.unit})
              </label>
              <input
                id="listing-wholesale-price"
                name="wholesalePrice"
                type="number"
                required
                min={1}
                step="any"
                value={wholesalePrice}
                onChange={(e) => setWholesalePrice(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="listing-min-order-qty" className="block text-xs font-medium text-slate-700 mb-1">
                Min Order Qty ({warehouseItem.unit})
              </label>
              <input
                id="listing-min-order-qty"
                name="minimumOrderQuantity"
                type="number"
                required
                min={1}
                step={1}
                value={minimumOrderQuantity}
                onChange={(e) => setMinimumOrderQuantity(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="listing-qty-limit" className="block text-xs font-medium text-slate-700 mb-1">
                Listing Qty Limit ({warehouseItem.unit})
              </label>
              <input
                id="listing-qty-limit"
                name="listingQuantityLimit"
                type="number"
                required
                min={currentReserved}
                step={1}
                value={listingQuantityLimit}
                onChange={(e) => setListingQuantityLimit(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <label
            htmlFor="listing-is-published"
            className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 cursor-pointer"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Publish on Retailer Marketplace
              </p>
              <p className="text-xs text-slate-500">
                Make this offer visible and orderable by registered retailers.
              </p>
            </div>
            <input
              id="listing-is-published"
              name="isPublished"
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-600"
            />
          </label>

          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {existingListing ? 'Save Listing' : 'Create Listing'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
