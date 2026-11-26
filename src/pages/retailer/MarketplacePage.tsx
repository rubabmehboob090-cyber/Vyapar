import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Database,
  LayoutGrid,
  Loader2,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  Table2,
  X,
  XCircle,
} from 'lucide-react';
import { ProductImage } from '../../components/common/ProductImage';
import { useToast } from '../../contexts/ToastContext';
import {
  extractFriendlyError,
  formatCurrency,
  formatQuantity,
} from '../../lib/validation';
import { computeOrderableQuantity } from '../../services/listingService';
import { placeSelfPickupOrder } from '../../services/orderService';
import {
  BusinessProfile,
  PRODUCT_CATEGORIES,
  WholesalerListing,
} from '../../types/vyapar';

interface MarketplacePageProps {
  retailer: BusinessProfile;
  listings: WholesalerListing[];
  wholesalers: BusinessProfile[];
  loading: boolean;
  seeding?: boolean;
  initialSearch?: string;
  initialWholesalerId?: string;
  onOrderPlaced: () => void;
  onLoadSampleData: () => void;
}

type SortOption = 'price_asc' | 'price_desc' | 'name_asc';
type ViewMode = 'cards' | 'compare';

function AvailabilityStatus({ available }: { available: boolean }) {
  return available ? (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
      Available
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600">
      <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
      Out of Stock
    </span>
  );
}

export function MarketplacePage({
  retailer,
  listings,
  wholesalers,
  loading,
  seeding = false,
  initialSearch = '',
  initialWholesalerId = 'All',
  onOrderPlaced,
  onLoadSampleData,
}: MarketplacePageProps) {
  const { showToast } = useToast();

  const [search, setSearch] = useState(initialSearch);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [cityFilter, setCityFilter] = useState('All');
  const [wholesalerFilter, setWholesalerFilter] = useState(initialWholesalerId);
  const [sortBy, setSortBy] = useState<SortOption>('price_asc');
  const [viewMode, setViewMode] = useState<ViewMode>('cards');

  const [selectedWholesaler, setSelectedWholesaler] = useState<BusinessProfile | null>(null);
  const [orderListing, setOrderListing] = useState<WholesalerListing | null>(null);
  const [orderQty, setOrderQty] = useState<string>('');
  const [orderNote, setOrderNote] = useState<string>('');
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    setWholesalerFilter(initialWholesalerId || 'All');
  }, [initialWholesalerId]);

  const activeWholesalerIds = useMemo(
    () => new Set(wholesalers.filter((w) => w.isActive && w.isVerified).map((w) => w.businessId)),
    [wholesalers]
  );

  const cities = useMemo(() => {
    const set = new Set(listings.map((l) => l.wholesalerCity).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [listings]);

  const filteredListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = listings.filter((l) => {
      if (!l.isPublished) return false;
      if (wholesalers.length > 0 && !activeWholesalerIds.has(l.wholesalerId)) return false;
      const matchesCat = categoryFilter === 'All' || l.category === categoryFilter;
      const matchesCity = cityFilter === 'All' || l.wholesalerCity === cityFilter;
      const matchesWholesaler =
        wholesalerFilter === 'All' || l.wholesalerId === wholesalerFilter;
      const matchesSearch =
        !q ||
        l.productName.toLowerCase().includes(q) ||
        l.brand.toLowerCase().includes(q) ||
        l.wholesalerName.toLowerCase().includes(q);
      return matchesCat && matchesCity && matchesWholesaler && matchesSearch;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.wholesalePrice - b.wholesalePrice;
      if (sortBy === 'price_desc') return b.wholesalePrice - a.wholesalePrice;
      return a.productName.localeCompare(b.productName);
    });
  }, [
    listings,
    wholesalers.length,
    activeWholesalerIds,
    categoryFilter,
    cityFilter,
    wholesalerFilter,
    search,
    sortBy,
  ]);

  const openOrderModal = (listing: WholesalerListing) => {
    setOrderListing(listing);
    setOrderQty(String(listing.minimumOrderQuantity));
    setOrderNote('');
    setOrderError(null);
  };

  const openWholesalerModal = (listing: WholesalerListing) => {
    const found = wholesalers.find((w) => w.businessId === listing.wholesalerId);
    if (found) {
      setSelectedWholesaler(found);
    } else {
      setSelectedWholesaler({
        businessId: listing.wholesalerId,
        ownerId: listing.ownerId,
        businessName: listing.wholesalerName,
        businessType: 'wholesaler',
        city: listing.wholesalerCity,
        address: listing.wholesalerAddress,
        phone: listing.wholesalerPhone,
        isVerified: true,
        isActive: true,
        createdAt: null,
        updatedAt: null,
      });
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderListing) return;
    setOrderError(null);

    const qty = Number(orderQty);
    const available = computeOrderableQuantity(orderListing);

    if (!Number.isFinite(qty) || qty <= 0) {
      setOrderError('Quantity must be greater than zero.');
      return;
    }
    if (qty < orderListing.minimumOrderQuantity) {
      setOrderError(
        `Minimum order quantity is ${orderListing.minimumOrderQuantity} ${orderListing.unit}.`
      );
      return;
    }
    if (qty > available) {
      setOrderError(
        available <= 0
          ? 'This product is currently unavailable at this wholesaler.'
          : 'Requested quantity exceeds wholesaler availability. Please enter a smaller quantity.'
      );
      return;
    }

    setOrderBusy(true);
    try {
      await placeSelfPickupOrder({
        retailer,
        listing: orderListing,
        quantity: qty,
        note: orderNote.trim() || undefined,
      });
      showToast(
        'Reservation submitted (Pending)',
        'success',
        `${qty} ${orderListing.unit} of ${orderListing.productName} requested from ${orderListing.wholesalerName}.`
      );
      setOrderListing(null);
      onOrderPlaced();
    } catch (err) {
      setOrderError(extractFriendlyError(err));
    } finally {
      setOrderBusy(false);
    }
  };

  const parsedOrderQty = Number(orderQty) || 0;
  const estimatedTotal = orderListing ? parsedOrderQty * orderListing.wholesalePrice : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Wholesaler Catalogue & Marketplace</h2>
          <p className="mt-1 text-sm text-slate-600">
            Search wholesaler catalogues, compare listed prices and availability, and submit stock reservation requests.
          </p>
        </div>

        {/* View Toggle */}
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'cards'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Cards
          </button>
          <button
            type="button"
            onClick={() => setViewMode('compare')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              viewMode === 'compare'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Compare Table
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <label htmlFor="marketplace-search" className="sr-only">
            Search marketplace listings
          </label>
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="marketplace-search"
            name="search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product name, brand, or wholesaler..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="marketplace-category" className="sr-only">
            Filter by category
          </label>
          <select
            id="marketplace-category"
            name="categoryFilter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          >
            <option value="All">All Categories</option>
            {PRODUCT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="marketplace-city" className="sr-only">
            Filter by city
          </label>
          <select
            id="marketplace-city"
            name="cityFilter"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          >
            {cities.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Cities' : c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="marketplace-sort" className="sr-only">
            Sort marketplace listings
          </label>
          <select
            id="marketplace-sort"
            name="sortBy"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          >
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="name_asc">Product Name: A–Z</option>
          </select>
        </div>
      </div>

      {wholesalerFilter !== 'All' && (
        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs">
          <span className="text-slate-600">
            Filtered by wholesaler:{' '}
            <strong className="text-slate-900">
              {wholesalers.find((w) => w.businessId === wholesalerFilter)?.businessName ||
                'Selected Supplier'}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => setWholesalerFilter('All')}
            className="font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Show all wholesalers
          </button>
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading published wholesaler catalogues...
        </div>
      ) : filteredListings.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No published wholesaler offers match your filters
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {listings.length === 0
              ? 'Load sample wholesale suppliers and published offers to compare prices and submit reservations.'
              : 'Try clearing your search term, category, or city filter.'}
          </p>
          {listings.length === 0 ? (
            <button
              type="button"
              disabled={seeding}
              onClick={onLoadSampleData}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors disabled:opacity-60"
            >
              {seeding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Database className="h-4 w-4" />
              )}
              {seeding ? 'Loading Sample Data...' : 'Load Sample Wholesalers & Offers'}
            </button>
          ) : (
            (search || categoryFilter !== 'All' || cityFilter !== 'All' || wholesalerFilter !== 'All') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('All');
                  setCityFilter('All');
                  setWholesalerFilter('All');
                }}
                className="mt-4 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Reset Filters
              </button>
            )
          )}
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredListings.map((listing) => {
            const orderable = computeOrderableQuantity(listing);
            const isAvailable = orderable >= listing.minimumOrderQuantity && orderable > 0;
            return (
              <div
                key={listing.listingId}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start gap-3.5">
                    <ProductImage
                      src={listing.imageUrl}
                      alt={listing.productName}
                      className="h-16 w-16"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-bold text-slate-900 truncate">
                        {listing.productName}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500 truncate">
                        {listing.brand ? `${listing.brand} · ` : ''}
                        {listing.category}
                      </p>
                      <button
                        type="button"
                        onClick={() => openWholesalerModal(listing)}
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                      >
                        <Building2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{listing.wholesalerName}</span>
                        <span className="text-slate-400 font-normal">
                          · {listing.wholesalerCity}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 border border-slate-100">
                    <div>
                      <p className="text-[11px] text-slate-500">Price / {listing.unit}</p>
                      <p className="mt-0.5 text-sm font-bold font-mono tabular-nums text-slate-900">
                        {formatCurrency(listing.wholesalePrice)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Availability</p>
                      <div className="mt-1">
                        <AvailabilityStatus available={isAvailable} />
                      </div>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Min Order</p>
                      <p className="mt-0.5 text-sm font-semibold font-mono tabular-nums text-slate-800">
                        {formatQuantity(listing.minimumOrderQuantity)} {listing.unit}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openWholesalerModal(listing)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Wholesaler Info
                  </button>
                  <button
                    type="button"
                    disabled={!isAvailable}
                    onClick={() => openOrderModal(listing)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    {isAvailable ? 'Request Reservation' : 'Unavailable'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-3">Wholesaler</th>
                  <th className="py-3 px-3">City</th>
                  <th className="py-3 px-3 text-right">Listed Price</th>
                  <th className="py-3 px-3">Availability</th>
                  <th className="py-3 px-3 text-right">Min Order</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredListings.map((listing) => {
                  const orderable = computeOrderableQuantity(listing);
                  const isAvailable = orderable >= listing.minimumOrderQuantity && orderable > 0;
                  return (
                    <tr key={listing.listingId} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ProductImage
                            src={listing.imageUrl}
                            alt={listing.productName}
                            className="h-9 w-9"
                          />
                          <div>
                            <p className="font-semibold text-slate-900">
                              {listing.productName}
                            </p>
                            <p className="text-xs text-slate-500">
                              {listing.brand ? `${listing.brand} · ` : ''}
                              {listing.unit}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => openWholesalerModal(listing)}
                          className="text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          {listing.wholesalerName}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {listing.wholesalerCity}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {formatCurrency(listing.wholesalePrice)} / {listing.unit}
                      </td>
                      <td className="py-3 px-3">
                        <AvailabilityStatus available={isAvailable} />
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600">
                        {formatQuantity(listing.minimumOrderQuantity)} {listing.unit}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => openOrderModal(listing)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
                        >
                          Reserve
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Wholesaler Details Modal */}
      {selectedWholesaler && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {selectedWholesaler.businessName}
                </h3>
                <p className="text-xs text-emerald-700 font-medium mt-0.5">
                  Verified Wholesale Supplier · Self-Pickup
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWholesaler(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close wholesaler info"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm text-slate-700">
              <div className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Pickup Address</p>
                  <p className="text-sm text-slate-900">
                    {selectedWholesaler.address}, {selectedWholesaler.city}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-medium text-slate-500">Contact Phone</p>
                  <p className="text-sm font-mono text-slate-900">
                    {selectedWholesaler.phone}
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setWholesalerFilter(selectedWholesaler.businessId);
                  setSelectedWholesaler(null);
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Filter by This Wholesaler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Reservation Modal */}
      {orderListing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <ProductImage
                  src={orderListing.imageUrl}
                  alt={orderListing.productName}
                  className="h-12 w-12"
                />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Request Stock Reservation
                  </h3>
                  <p className="text-xs text-slate-500">
                    {orderListing.productName} · {orderListing.wholesalerName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOrderListing(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close reservation modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitOrder} className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 border border-slate-100 text-xs">
                <div>
                  <p className="text-slate-500">Unit Price</p>
                  <p className="font-bold font-mono tabular-nums text-slate-900">
                    {formatCurrency(orderListing.wholesalePrice)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Min Order</p>
                  <p className="font-semibold font-mono tabular-nums text-slate-900">
                    {formatQuantity(orderListing.minimumOrderQuantity)} {orderListing.unit}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Status</p>
                  <div className="mt-0.5">
                    <AvailabilityStatus available={computeOrderableQuantity(orderListing) > 0} />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="marketplace-order-quantity" className="block text-xs font-medium text-slate-700 mb-1">
                  Requested Quantity ({orderListing.unit})
                </label>
                <input
                  id="marketplace-order-quantity"
                  name="orderQty"
                  type="number"
                  required
                  min={orderListing.minimumOrderQuantity}
                  step={1}
                  value={orderQty}
                  onChange={(e) => setOrderQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="marketplace-order-note" className="block text-xs font-medium text-slate-700 mb-1">
                  Note for Wholesaler (Optional)
                </label>
                <input
                  id="marketplace-order-note"
                  name="orderNote"
                  type="text"
                  maxLength={300}
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="e.g., Preferred pickup day or time..."
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="rounded-lg border border-slate-200 p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Fulfillment Method</span>
                  <span className="font-semibold text-slate-900">Self-Pickup</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Pickup Location</span>
                  <span className="font-medium text-slate-800 text-right">
                    {orderListing.wholesalerAddress}, {orderListing.wholesalerCity}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-100 text-sm">
                  <span className="font-semibold text-slate-900">Estimated Total</span>
                  <span className="font-bold font-mono tabular-nums text-emerald-700">
                    {formatCurrency(estimatedTotal)}
                  </span>
                </div>
              </div>

              {orderError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {orderError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setOrderListing(null)}
                  disabled={orderBusy}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={orderBusy}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {orderBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Reservation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
