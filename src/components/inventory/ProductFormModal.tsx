import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import {
  BusinessProfile,
  InventoryRecord,
  PRESET_PRODUCT_IMAGES,
  PRODUCT_CATEGORIES,
  PRODUCT_UNITS,
  Product,
} from '../../types/vyapar';
import { addInventoryProduct, updateInventoryProduct } from '../../services/inventoryService';
import { extractFriendlyError } from '../../lib/validation';
import { useToast } from '../../contexts/ToastContext';

interface ProductFormModalProps {
  open: boolean;
  business: BusinessProfile;
  catalogProducts: Product[];
  editingItem?: InventoryRecord | null;
  onClose: () => void;
}

export function ProductFormModal({
  open,
  business,
  catalogProducts,
  editingItem,
  onClose,
}: ProductFormModalProps) {
  const { showToast } = useToast();
  const isRetailer = business.businessType === 'retailer';
  const isDistributor = business.businessType === 'distributor';
  const isEditing = Boolean(editingItem);

  const [selectedProductId, setSelectedProductId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<string>(PRODUCT_CATEGORIES[0]);
  const [unit, setUnit] = useState<string>(PRODUCT_UNITS[0]);
  const [quantityOnHand, setQuantityOnHand] = useState<string>('0');
  const [minimumStock, setMinimumStock] = useState<string>('10');
  const [purchasePrice, setPurchasePrice] = useState<string>('0');
  const [sellingPrice, setSellingPrice] = useState<string>('0');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingItem) {
      setSelectedProductId(editingItem.productId);
      setName(editingItem.productName);
      setBrand(editingItem.brand);
      setCategory(editingItem.category);
      setUnit(editingItem.unit);
      setQuantityOnHand(String(editingItem.quantityOnHand));
      setMinimumStock(String(editingItem.minimumStock ?? 0));
      setPurchasePrice(String(editingItem.purchasePrice || 0));
      setSellingPrice(String(editingItem.sellingPrice || 0));
      setImageUrl(editingItem.imageUrl || '');
    } else {
      setSelectedProductId(undefined);
      setName('');
      setBrand('');
      setCategory(PRODUCT_CATEGORIES[0]);
      setUnit(PRODUCT_UNITS[0]);
      setQuantityOnHand('0');
      setMinimumStock(isRetailer ? '5' : '15');
      setPurchasePrice('0');
      setSellingPrice('0');
      setImageUrl('');
    }
  }, [open, editingItem, isRetailer]);

  const matchingCatalogItems = useMemo(() => {
    if (isEditing || !name.trim()) return [];
    const q = name.trim().toLowerCase();
    return catalogProducts
      .filter((p) => p.nameLower.includes(q))
      .slice(0, 4);
  }, [isEditing, name, catalogProducts]);

  if (!open) return null;

  const applyCatalogProduct = (p: Product) => {
    setSelectedProductId(p.productId);
    setName(p.name);
    setBrand(p.brand);
    setCategory(p.category);
    setUnit(p.unit);
    if (p.imageUrl) setImageUrl(p.imageUrl);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const qtyNum = Number(quantityOnHand);
    const minNum = Number(minimumStock || 0);
    const buyNum = Number(purchasePrice || 0);
    const sellNum = Number(sellingPrice || 0);

    if (Number.isNaN(qtyNum) || qtyNum < 0) {
      setErrorMsg('Quantity must be zero or greater.');
      return;
    }
    if (Number.isNaN(minNum) || minNum < 0) {
      setErrorMsg('Minimum stock threshold must be zero or greater.');
      return;
    }

    setBusy(true);
    try {
      if (editingItem) {
        await updateInventoryProduct(business, editingItem.inventoryId, {
          productName: name,
          brand,
          category,
          unit,
          imageUrl,
          quantityOnHand: qtyNum,
          minimumStock: minNum,
          purchasePrice: buyNum,
          sellingPrice: sellNum,
        });
        showToast('Product updated', 'success', `${name} inventory saved.`);
      } else {
        await addInventoryProduct(business, {
          productId: selectedProductId,
          name,
          brand,
          category,
          unit,
          imageUrl,
          quantityOnHand: qtyNum,
          minimumStock: minNum,
          purchasePrice: buyNum,
          sellingPrice: sellNum,
        });
        showToast('Product added to inventory', 'success', `${name} (${qtyNum} ${unit})`);
      }
      onClose();
    } catch (err) {
      setErrorMsg(extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl my-8">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 id="product-modal-title" className="text-base font-bold text-slate-900">
            {isEditing
              ? 'Edit Product Inventory'
              : isRetailer
              ? 'Add Product to Shop Inventory'
              : isDistributor
              ? 'Add Product to Distributor Stock'
              : 'Add Product to Warehouse Inventory'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="product-form-name" className="block text-xs font-medium text-slate-700 mb-1">
              Product Name
            </label>
            <input
              id="product-form-name"
              name="productName"
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!isEditing) setSelectedProductId(undefined);
              }}
              placeholder="e.g., Cooking Oil"
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
            {matchingCatalogItems.length > 0 && !selectedProductId && (
              <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
                <p className="text-[11px] font-semibold text-emerald-900 mb-1.5 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  Matching shared catalog products (links automatically across dashboards):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {matchingCatalogItems.map((p) => (
                    <button
                      key={p.productId}
                      type="button"
                      onClick={() => applyCatalogProduct(p)}
                      className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-emerald-50 transition-colors"
                    >
                      {p.name}
                      {p.brand ? ` · ${p.brand}` : ''} · {p.unit}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="product-form-brand" className="block text-xs font-medium text-slate-700 mb-1">
                Brand (Optional)
              </label>
              <input
                id="product-form-brand"
                name="brand"
                type="text"
                value={brand}
                onChange={(e) => {
                  setBrand(e.target.value);
                  if (!isEditing) setSelectedProductId(undefined);
                }}
                placeholder="e.g., Dalda"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="product-form-category" className="block text-xs font-medium text-slate-700 mb-1">
                Category
              </label>
              <select
                id="product-form-category"
                name="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="product-form-unit" className="block text-xs font-medium text-slate-700 mb-1">
                Unit
              </label>
              <select
                id="product-form-unit"
                name="unit"
                value={unit}
                onChange={(e) => {
                  setUnit(e.target.value);
                  if (!isEditing) setSelectedProductId(undefined);
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                {PRODUCT_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="product-form-quantity" className="block text-xs font-medium text-slate-700 mb-1">
                {isRetailer ? 'Current Quantity' : 'Physical Quantity'} ({unit})
              </label>
              <input
                id="product-form-quantity"
                name="quantityOnHand"
                type="number"
                required
                min={editingItem ? editingItem.reservedQuantity : 0}
                step="any"
                value={quantityOnHand}
                onChange={(e) => setQuantityOnHand(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
              {editingItem && editingItem.reservedQuantity > 0 && (
                <p className="mt-1 text-[11px] text-amber-700">
                  Minimum {editingItem.reservedQuantity} {unit} reserved for active orders.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="product-form-min-stock" className="block text-xs font-medium text-slate-700 mb-1">
                Minimum Stock Threshold ({unit})
              </label>
              <input
                id="product-form-min-stock"
                name="minimumStock"
                type="number"
                required
                min={0}
                step="any"
                value={minimumStock}
                onChange={(e) => setMinimumStock(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="product-form-purchase-price" className="block text-xs font-medium text-slate-700 mb-1">
                Purchase Cost per {unit} (Rs.)
              </label>
              <input
                id="product-form-purchase-price"
                name="purchasePrice"
                type="number"
                min={0}
                step="any"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="product-form-selling-price" className="block text-xs font-medium text-slate-700 mb-1">
                {isDistributor ? 'Distributor List Price' : 'Selling Price'} per {unit} (Rs.)
              </label>
              <input
                id="product-form-selling-price"
                name="sellingPrice"
                type="number"
                min={0}
                step="any"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="product-form-image-url" className="block text-xs font-medium text-slate-700 mb-1">
              Product Image (Optional URL or Studio Preset)
            </label>
            <input
              id="product-form-image-url"
              name="imageUrl"
              type="text"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://... or select a studio preset below"
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PRESET_PRODUCT_IMAGES.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setImageUrl(preset.url)}
                  className={`flex flex-col items-center rounded-lg border p-1.5 text-center transition-colors ${
                    imageUrl === preset.url
                      ? 'border-emerald-600 bg-emerald-50/50'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    className="h-12 w-full rounded object-cover"
                  />
                  <span className="mt-1 text-[10px] font-medium text-slate-600 line-clamp-1">
                    {preset.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {errorMsg}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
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
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? 'Save Changes' : 'Add Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
