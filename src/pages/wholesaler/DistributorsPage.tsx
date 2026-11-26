import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Database,
  Info,
  Loader2,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  ShoppingCart,
  Truck,
  X,
} from 'lucide-react';
import { ProductImage } from '../../components/common/ProductImage';
import { useToast } from '../../contexts/ToastContext';
import { extractFriendlyError, formatCurrency, formatQuantity } from '../../lib/validation';
import { createPurchaseOrder } from '../../services/distributorService';
import {
  BusinessProfile,
  DistributorListing,
  PRODUCT_CATEGORIES,
} from '../../types/vyapar';

interface DistributorsPageProps {
  wholesaler: BusinessProfile;
  distributors: BusinessProfile[];
  catalog: DistributorListing[];
  loading: boolean;
  seeding?: boolean;
  initialSearch?: string;
  onPurchaseOrderCreated: () => void;
  onLoadSampleData: () => void;
}

export function DistributorsPage({
  wholesaler,
  distributors,
  catalog,
  loading,
  seeding = false,
  initialSearch = '',
  onPurchaseOrderCreated,
  onLoadSampleData,
}: DistributorsPageProps) {
  const { showToast } = useToast();

  const [search, setSearch] = useState(initialSearch);
  const [cityFilter, setCityFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [distributorFilter, setDistributorFilter] = useState('All');

  const [selectedListing, setSelectedListing] = useState<DistributorListing | null>(null);
  const [orderQty, setOrderQty] = useState('10');
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
      setDistributorFilter('All');
      setCategoryFilter('All');
    }
  }, [initialSearch]);

  const cities = useMemo(() => {
    const set = new Set(distributors.map((d) => d.city).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [distributors]);

  const offerCountByDistributor = useMemo(() => {
    const map = new Map<string, number>();
    catalog.forEach((l) => {
      map.set(l.distributorId, (map.get(l.distributorId) || 0) + 1);
    });
    return map;
  }, [catalog]);

  const filteredDistributors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return distributors.filter((d) => {
      const matchesCity = cityFilter === 'All' || d.city === cityFilter;
      const matchesSearch =
        !q ||
        d.businessName.toLowerCase().includes(q) ||
        d.city.toLowerCase().includes(q) ||
        d.address.toLowerCase().includes(q);
      return matchesCity && matchesSearch;
    });
  }, [distributors, cityFilter, search]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      const matchesDist =
        distributorFilter === 'All' || item.distributorId === distributorFilter;
      const matchesCity =
        cityFilter === 'All' || item.distributorCity === cityFilter;
      const matchesCat =
        categoryFilter === 'All' || item.category === categoryFilter;
      const matchesSearch =
        !q ||
        item.productName.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        item.distributorName.toLowerCase().includes(q) ||
        item.distributorCity.toLowerCase().includes(q);
      return matchesDist && matchesCity && matchesCat && matchesSearch;
    });
  }, [catalog, distributorFilter, cityFilter, categoryFilter, search]);

  const openOrderModal = (listing: DistributorListing) => {
    const suggestedQty = Math.min(
      listing.availableQuantity,
      Math.max(listing.minimumOrderQuantity, 20)
    );
    setSelectedListing(listing);
    setOrderQty(String(Math.max(listing.minimumOrderQuantity, suggestedQty)));
    setOrderNotes('');
    setModalError(null);
  };

  const handleSubmitPO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedListing) return;
    setModalError(null);

    const qty = Number(orderQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setModalError('Quantity must be greater than zero.');
      return;
    }
    if (qty < selectedListing.minimumOrderQuantity) {
      setModalError(
        `Minimum order quantity is ${selectedListing.minimumOrderQuantity} ${selectedListing.unit}.`
      );
      return;
    }
    if (qty > selectedListing.availableQuantity) {
      setModalError(
        `Distributor currently has ${selectedListing.availableQuantity} ${selectedListing.unit} available.`
      );
      return;
    }

    setSubmitting(true);
    try {
      await createPurchaseOrder({
        wholesaler,
        listing: selectedListing,
        quantity: qty,
        notes: orderNotes.trim() || undefined,
      });
      showToast(
        'Purchase order submitted',
        'success',
        `Ordered ${qty} ${selectedListing.unit} of ${selectedListing.productName} from ${selectedListing.distributorName}.`
      );
      setSelectedListing(null);
      onPurchaseOrderCreated();
    } catch (err) {
      setModalError(extractFriendlyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Registered Distributors & Supply</h2>
          <p className="mt-1 text-sm text-slate-600">
            Browse verified distributors, compare supply prices, and create digital purchase orders for warehouse replenishment.
          </p>
        </div>
        {distributors.length === 0 && !loading && (
          <button
            type="button"
            disabled={seeding}
            onClick={onLoadSampleData}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap disabled:opacity-60 shrink-0"
          >
            {seeding ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Database className="h-4 w-4" />
            )}
            {seeding ? 'Loading Sample Data...' : 'Load Sample Distributors'}
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative lg:col-span-2">
          <label htmlFor="distributors-search" className="sr-only">
            Search distributors or products
          </label>
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="distributors-search"
            name="search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products, brands, or distributor names..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="distributors-city-filter" className="sr-only">
            Filter by distributor city
          </label>
          <select
            id="distributors-city-filter"
            name="cityFilter"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
          >
            {cities.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Cities' : c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="distributors-category-filter" className="sr-only">
            Filter by product category
          </label>
          <select
            id="distributors-category-filter"
            name="categoryFilter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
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

      {/* Registered Distributors Cards */}
      {distributors.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Verified Distributors ({filteredDistributors.length})
            </h3>
            {distributorFilter !== 'All' && (
              <button
                type="button"
                onClick={() => setDistributorFilter('All')}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                Show all distributors
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDistributors.map((d) => {
              const count = offerCountByDistributor.get(d.businessId) || 0;
              const isSelected = distributorFilter === d.businessId;
              return (
                <div
                  key={d.businessId}
                  className={`rounded-xl border bg-white p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isSelected ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900">{d.businessName}</h4>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                        Verified
                      </span>
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-slate-600">
                      <p className="flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span>
                          {d.address}, {d.city}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="font-mono">{d.phone}</span>
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs text-slate-500 tabular-nums">
                      {count} catalogue item{count === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDistributorFilter(isSelected ? 'All' : d.businessId)
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {isSelected ? 'Selected' : 'Filter Catalogue'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Distributor Catalogue Offers */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Distributor Product Catalogue ({filteredCatalog.length})
          </h3>
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Clear search
            </button>
          )}
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading distributor catalogues...
          </div>
        ) : filteredCatalog.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <Building2 className="h-8 w-8 text-slate-300 mx-auto" />
            <p className="mt-3 text-sm font-semibold text-slate-800">
              {catalog.length === 0
                ? 'No distributor supply listings available yet'
                : 'No matching distributor products found'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {catalog.length === 0
                ? 'Distributors publish bulk supply listings here, or load sample data to test end-to-end purchase orders.'
                : 'Try clearing your search or category filter.'}
            </p>
            {catalog.length === 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={onLoadSampleData}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {seeding ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Database className="h-4 w-4" />
                )}
                {seeding ? 'Loading Sample Data...' : 'Load Sample Distributors & Catalogue'}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCatalog.map((item) => {
              const inStock = item.availableQuantity >= item.minimumOrderQuantity;
              return (
                <div
                  key={item.listingId}
                  className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <ProductImage
                        src={item.imageUrl}
                        alt={item.productName}
                        className="h-14 w-14"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-900 truncate">
                            {item.productName}
                          </h4>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold shrink-0 ${
                              inStock
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-rose-200 bg-rose-50 text-rose-800'
                            }`}
                          >
                            {inStock ? 'Available' : 'Out of Stock'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          {item.brand ? `${item.brand} · ` : ''}
                          {item.category}
                        </p>
                        <p className="mt-1 text-xs font-medium text-slate-700 flex items-center gap-1">
                          <Truck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {item.distributorName} ({item.distributorCity})
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 border border-slate-100 text-xs">
                      <div>
                        <span className="text-slate-500">Supply Price</span>
                        <p className="font-mono tabular-nums font-bold text-slate-900">
                          {formatCurrency(item.distributorPrice)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Min Order</span>
                        <p className="font-mono tabular-nums font-semibold text-slate-800">
                          {formatQuantity(item.minimumOrderQuantity)} {item.unit}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Available</span>
                        <p className="font-mono tabular-nums font-semibold text-emerald-700">
                          {formatQuantity(item.availableQuantity)} {item.unit}
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!inStock}
                    onClick={() => openOrderModal(item)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    {inStock ? 'Create Purchase Order' : 'Currently Unavailable'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Create Purchase Order Modal */}
      {selectedListing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-po-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 id="create-po-modal-title" className="text-base font-bold text-slate-900">
                  Create Digital Purchase Order
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Supplier: {selectedListing.distributorName} ({selectedListing.distributorCity})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedListing(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close purchase order modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPO} className="mt-4 space-y-4">
              <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3 border border-slate-100">
                <ProductImage
                  src={selectedListing.imageUrl}
                  alt={selectedListing.productName}
                  className="h-12 w-12"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {selectedListing.productName}
                  </p>
                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    {formatCurrency(selectedListing.distributorPrice)} / {selectedListing.unit} · MOQ:{' '}
                    {formatQuantity(selectedListing.minimumOrderQuantity)} {selectedListing.unit}
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="po-order-quantity"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Order Quantity ({selectedListing.unit})
                </label>
                <input
                  id="po-order-quantity"
                  name="quantity"
                  type="number"
                  required
                  min={selectedListing.minimumOrderQuantity}
                  max={selectedListing.availableQuantity}
                  step="1"
                  value={orderQty}
                  onChange={(e) => setOrderQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Available from distributor: {formatQuantity(selectedListing.availableQuantity)}{' '}
                  {selectedListing.unit}
                </p>
              </div>

              <div>
                <label
                  htmlFor="po-order-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Delivery / Receiving Notes (Optional)
                </label>
                <textarea
                  id="po-order-notes"
                  name="notes"
                  rows={2}
                  maxLength={300}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="e.g., Deliver at Warehouse Gate 2 before 4 PM..."
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">Estimated PO Total</span>
                <span className="text-base font-bold font-mono tabular-nums text-slate-900">
                  {formatCurrency(
                    Math.max(0, Number(orderQty) || 0) * selectedListing.distributorPrice
                  )}
                </span>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs text-sky-900">
                <Info className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
                <span>
                  Creating or dispatching a purchase order does not add stock automatically. Your warehouse inventory updates only after you confirm actual goods received.
                </span>
              </div>

              {modalError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                  {modalError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setSelectedListing(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Purchase Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
