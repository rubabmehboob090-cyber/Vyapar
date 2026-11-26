import { useMemo, useState } from 'react';
import { Building2, Database, Loader2, MapPin, Phone, Search, ShieldCheck, Store } from 'lucide-react';
import { BusinessProfile, WholesalerListing } from '../../types/vyapar';

interface FindWholesalersPageProps {
  wholesalers: BusinessProfile[];
  listings: WholesalerListing[];
  loading: boolean;
  seeding?: boolean;
  onBrowseWholesaler: (wholesalerId: string) => void;
  onLoadSampleData: () => void;
}

export function FindWholesalersPage({
  wholesalers,
  listings,
  loading,
  seeding = false,
  onBrowseWholesaler,
  onLoadSampleData,
}: FindWholesalersPageProps) {
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('All');

  const cities = useMemo(() => {
    const set = new Set(wholesalers.map((w) => w.city).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [wholesalers]);

  const listingCountByWholesaler = useMemo(() => {
    const map = new Map<string, number>();
    listings.forEach((l) => {
      map.set(l.wholesalerId, (map.get(l.wholesalerId) || 0) + 1);
    });
    return map;
  }, [listings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return wholesalers.filter((w) => {
      const matchesCity = cityFilter === 'All' || w.city === cityFilter;
      const matchesSearch =
        !q ||
        w.businessName.toLowerCase().includes(q) ||
        w.city.toLowerCase().includes(q) ||
        w.address.toLowerCase().includes(q);
      return matchesCity && matchesSearch;
    });
  }, [wholesalers, search, cityFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Find Wholesalers</h2>
        <p className="mt-1 text-sm text-slate-600">
          Discover verified wholesale distributors and inspect their pickup locations and product catalogs.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <label htmlFor="find-wholesalers-search" className="sr-only">
            Search wholesalers
          </label>
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="find-wholesalers-search"
            name="search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search wholesaler name, city, or street address..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="find-wholesalers-city" className="sr-only">
            Filter wholesalers by city
          </label>
          <select
            id="find-wholesalers-city"
            name="cityFilter"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="w-full sm:w-auto rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
          >
            {cities.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Cities' : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading registered wholesalers...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Building2 className="h-8 w-8 text-slate-300 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            {wholesalers.length === 0
              ? 'No wholesalers available yet'
              : 'No matching wholesalers found'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {wholesalers.length === 0
              ? 'Load sample wholesalers, product offers, and starter inventory to browse suppliers right away.'
              : 'Try adjusting your search query or city filter.'}
          </p>
          {wholesalers.length === 0 && (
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
              {seeding ? 'Loading Sample Data...' : 'Load Sample Wholesalers & Data'}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((w) => {
            const count = listingCountByWholesaler.get(w.businessId) || 0;
            return (
              <div
                key={w.businessId}
                className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">{w.businessName}</h3>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      Verified
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                    <p className="flex items-start gap-2">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span>
                        {w.address}, {w.city}
                      </span>
                    </p>
                    <p className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono">{w.phone}</span>
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-600 tabular-nums">
                    {count} active {count === 1 ? 'listing' : 'listings'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onBrowseWholesaler(w.businessId)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Store className="h-3.5 w-3.5" />
                    View Listings
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
