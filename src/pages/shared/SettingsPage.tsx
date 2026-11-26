import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Database,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { extractFriendlyError } from '../../lib/validation';
import { updateAccountAndBusinessSettings } from '../../services/authService';
import {
  seedDistributorSampleData,
  seedRetailerSampleData,
  seedWholesalerSampleData,
} from '../../services/seedService';
import { UserRole } from '../../types/vyapar';

interface SettingsPageProps {
  onSwitchRole?: (targetRole: UserRole) => Promise<void>;
  switchingRole?: boolean;
}

const ROLE_OPTIONS: Array<{ role: UserRole; label: string }> = [
  { role: 'retailer', label: 'Retailer' },
  { role: 'wholesaler', label: 'Wholesaler' },
  { role: 'distributor', label: 'Distributor' },
];

export function SettingsPage({ onSwitchRole, switchingRole = false }: SettingsPageProps) {
  const { userProfile, businessProfile, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(userProfile?.fullName || '');
  const [phone, setPhone] = useState(businessProfile?.phone || userProfile?.phone || '');
  const [businessName, setBusinessName] = useState(businessProfile?.businessName || '');
  const [city, setCity] = useState(businessProfile?.city || '');
  const [address, setAddress] = useState(businessProfile?.address || '');
  const [busy, setBusy] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    setFullName(userProfile?.fullName || '');
    setPhone(businessProfile?.phone || userProfile?.phone || '');
    setBusinessName(businessProfile?.businessName || '');
    setCity(businessProfile?.city || '');
    setAddress(businessProfile?.address || '');
  }, [userProfile, businessProfile]);

  if (!userProfile || !businessProfile) return null;

  const addressLabel =
    businessProfile.businessType === 'wholesaler'
      ? 'Warehouse Pickup Address'
      : businessProfile.businessType === 'distributor'
      ? 'Distribution Hub Address'
      : 'Shop Address';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateAccountAndBusinessSettings({
        uid: userProfile.uid,
        businessId: businessProfile.businessId,
        role: userProfile.role,
        fullName,
        phone,
        email: userProfile.email,
        businessName,
        city,
        address,
      });
      await refreshProfile();
      showToast('Business settings saved', 'success');
    } catch (err) {
      showToast('Could not update settings', 'error', extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSeedSampleData = async () => {
    if (seeding) return;
    setSeeding(true);
    try {
      if (userProfile.role === 'retailer') {
        await seedRetailerSampleData(businessProfile);
        showToast(
          'Sample shop & marketplace data loaded',
          'success',
          'Added sample shop products, 3 wholesale suppliers, marketplace offers, and sample reservations.'
        );
      } else if (userProfile.role === 'wholesaler') {
        await seedWholesalerSampleData(businessProfile);
        showToast(
          'Sample warehouse, distributor & order data loaded',
          'success',
          'Added warehouse products, published listings, 3 retailer reservations, 2 distributors, and 2 purchase orders.'
        );
      } else {
        await seedDistributorSampleData(businessProfile);
        showToast(
          'Sample distributor catalogue & PO data loaded',
          'success',
          'Added 5 bulk supply products, published distributor listings, and 2 incoming purchase orders.'
        );
      }
    } catch (err) {
      showToast('Could not load sample data', 'error', extractFriendlyError(err));
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Account & Business Settings</h2>
        <p className="mt-1 text-sm text-slate-600">
          Update your contact details and {addressLabel.toLowerCase()}.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-slate-500">Account Role</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-semibold text-slate-900 capitalize">
              {userProfile.role}
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            {businessProfile.isVerified ? 'Verified Active Business' : 'Pending Verification'}
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-full-name" className="block text-xs font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="settings-full-name"
                name="fullName"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="settings-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email Address
              </label>
              <input
                id="settings-email"
                name="email"
                type="email"
                autoComplete="email"
                disabled
                value={userProfile.email}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500 cursor-not-allowed"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-business-name" className="block text-xs font-medium text-slate-700 mb-1">
                Business Name
              </label>
              <input
                id="settings-business-name"
                name="businessName"
                type="text"
                autoComplete="organization"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="settings-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Business Phone
              </label>
              <input
                id="settings-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-city" className="block text-xs font-medium text-slate-700 mb-1">
                City
              </label>
              <input
                id="settings-city"
                name="city"
                type="text"
                autoComplete="address-level2"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="settings-address" className="block text-xs font-medium text-slate-700 mb-1">
                {addressLabel}
              </label>
              <input
                id="settings-address"
                name="address"
                type="text"
                autoComplete="street-address"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              )}
              Save Changes
            </button>
          </div>
        </form>
      </div>

      {/* Multi-Role Testing Workspace Switcher */}
      {onSwitchRole && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-emerald-600" />
              Workspace Role Switcher
            </h3>
            <p className="mt-1 text-xs text-slate-600 max-w-lg leading-relaxed">
              Switch your active business workspace between Retailer, Wholesaler, and Distributor portals to preview or test end-to-end B2B workflows from one account.
            </p>
          </div>
          <div
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 shrink-0"
            role="group"
            aria-label="Switch active business workspace"
          >
            {ROLE_OPTIONS.map((opt) => {
              const isCurrent = userProfile.role === opt.role;
              return (
                <button
                  key={opt.role}
                  type="button"
                  disabled={switchingRole || isCurrent}
                  onClick={() => void onSwitchRole(opt.role)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-white hover:text-slate-900 disabled:opacity-60'
                  }`}
                >
                  {switchingRole && !isCurrent && (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  )}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sample Data Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Sample Workspace Data</h3>
          <p className="mt-1 text-xs text-slate-600 max-w-lg leading-relaxed">
            {userProfile.role === 'retailer'
              ? 'Populate missing sample shop products, low/out-of-stock alerts, 3 competing wholesale suppliers, and sample self-pickup reservations without overwriting your existing items.'
              : userProfile.role === 'wholesaler'
              ? 'Populate missing sample warehouse products, published marketplace offers, 3 incoming retailer reservations, 2 registered distributors, and 2 distributor purchase orders.'
              : 'Populate missing sample distributor stock, published supply listings, and 2 incoming wholesaler purchase orders without overwriting existing items.'}
          </p>
        </div>
        <button
          type="button"
          disabled={seeding}
          onClick={() => void handleSeedSampleData()}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap disabled:opacity-60 shrink-0"
        >
          {seeding ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Database className="h-4 w-4 text-emerald-600" />
          )}
          {seeding ? 'Loading Sample Data...' : 'Load Sample Data'}
        </button>
      </div>
    </div>
  );
}
