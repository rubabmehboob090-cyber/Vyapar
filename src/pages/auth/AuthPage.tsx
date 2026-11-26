import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  Loader2,
  Store,
  Truck,
  Warehouse,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { extractFriendlyError } from '../../lib/validation';
import {
  createProfileRecordsForUser,
  loginWithEmail,
  loginWithGoogle,
  logoutUser,
  registerWithEmail,
  sendResetEmail,
} from '../../services/authService';
import {
  seedDistributorSampleData,
  seedRetailerSampleData,
  seedWholesalerSampleData,
} from '../../services/seedService';
import { UserRole } from '../../types/vyapar';

type AuthMode = 'login' | 'register' | 'forgot';

export function AuthPage() {
  const { firebaseUser, needsOnboarding, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<AuthMode>('login');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emailProviderDisabled, setEmailProviderDisabled] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // Form states
  const [role, setRole] = useState<UserRole>('retailer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [includeSampleData, setIncludeSampleData] = useState(true);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setEmailProviderDisabled(false);
    setBusy(true);
    try {
      await loginWithEmail(email, password);
      await refreshProfile();
      showToast('Signed in successfully', 'success');
    } catch (err) {
      const msg = extractFriendlyError(err);
      if (msg === 'auth/operation-not-allowed') {
        setEmailProviderDisabled(true);
        setErrorMsg(
          'Email/Password sign-in is not enabled in this Firebase project yet. Enable it in Firebase Console or use Google Sign-In below.'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setEmailProviderDisabled(false);

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const { businessProfile } = await registerWithEmail({
        fullName,
        email,
        password,
        phone,
        role,
        businessName,
        city,
        address,
      });
      if (includeSampleData) {
        try {
          if (role === 'retailer') {
            await seedRetailerSampleData(businessProfile);
          } else if (role === 'wholesaler') {
            await seedWholesalerSampleData(businessProfile);
          } else {
            await seedDistributorSampleData(businessProfile);
          }
        } catch (seedErr) {
          showToast(
            'Account created, sample data incomplete',
            'info',
            extractFriendlyError(seedErr)
          );
        }
      }
      await refreshProfile();
      showToast(
        includeSampleData
          ? 'Account created with sample data'
          : 'Account & business profile created',
        'success'
      );
    } catch (err) {
      const msg = extractFriendlyError(err);
      if (msg === 'auth/operation-not-allowed') {
        setEmailProviderDisabled(true);
        setErrorMsg(
          'Email/Password registration is not enabled in Firebase Console yet. Follow the quick setup guide below or register with Google.'
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setResetSent(false);
    if (!email.trim()) {
      setErrorMsg('Please enter your account email address.');
      return;
    }
    setBusy(true);
    try {
      await sendResetEmail(email);
      setResetSent(true);
      showToast('Password reset email sent', 'success');
    } catch (err) {
      setErrorMsg(extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setEmailProviderDisabled(false);
    setBusy(true);
    try {
      await loginWithGoogle();
      await refreshProfile();
    } catch (err) {
      setErrorMsg(extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const { businessProfile } = await createProfileRecordsForUser(firebaseUser, {
        fullName: fullName || firebaseUser.displayName || '',
        email: firebaseUser.email || '',
        phone,
        role,
        businessName,
        city,
        address,
      });
      if (includeSampleData) {
        try {
          if (role === 'retailer') {
            await seedRetailerSampleData(businessProfile);
          } else if (role === 'wholesaler') {
            await seedWholesalerSampleData(businessProfile);
          } else {
            await seedDistributorSampleData(businessProfile);
          }
        } catch (seedErr) {
          showToast(
            'Profile activated, sample data incomplete',
            'info',
            extractFriendlyError(seedErr)
          );
        }
      }
      await refreshProfile();
      showToast(
        includeSampleData ? 'Business profile & sample data ready' : 'Business profile activated',
        'success'
      );
    } catch (err) {
      setErrorMsg(extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  // Onboarding screen for Google-authenticated users who haven't set up their business profile yet
  if (needsOnboarding && firebaseUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white font-bold">
                V
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900">
                  Complete Your Vyapar Business Profile
                </h1>
                <p className="text-xs text-slate-500">
                  Signed in as {firebaseUser.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logoutUser()}
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Switch account
            </button>
          </div>

          <form onSubmit={handleCompleteOnboarding} className="mt-6 space-y-5">
            <div>
              <p className="block text-xs font-semibold text-slate-700 mb-2">
                Select Business Role
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setRole('retailer')}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    role === 'retailer'
                      ? 'border-emerald-600 bg-emerald-50/60'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <Store className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Retailer</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Shop inventory, alerts & wholesaler reservations.
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setRole('wholesaler')}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    role === 'wholesaler'
                      ? 'border-emerald-600 bg-emerald-50/60'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <Warehouse className="h-5 w-5 text-slate-900 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Wholesaler</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Warehouse stock, reservations & distributor POs.
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setRole('distributor')}
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    role === 'distributor'
                      ? 'border-emerald-600 bg-emerald-50/60'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <Truck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Distributor</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Supply catalogue & fulfill wholesaler purchase orders.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="onboard-full-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  id="onboard-full-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName || firebaseUser.displayName || ''}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Ayesha Khan"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="onboard-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  id="onboard-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+92 300 1234567"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="onboard-business-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Business Name
                </label>
                <input
                  id="onboard-business-name"
                  name="businessName"
                  type="text"
                  autoComplete="organization"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder={role === 'retailer' ? 'e.g., Metro Mart' : 'e.g., Horizon Wholesale'}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="onboard-city" className="block text-xs font-medium text-slate-700 mb-1">
                  City
                </label>
                <input
                  id="onboard-city"
                  name="city"
                  type="text"
                  autoComplete="address-level2"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Lahore"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="onboard-address" className="block text-xs font-medium text-slate-700 mb-1">
                Business Address
              </label>
              <input
                id="onboard-address"
                name="address"
                type="text"
                autoComplete="street-address"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop / Warehouse street address for self-pickup"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <label
              htmlFor="onboard-include-sample-data"
              className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 cursor-pointer"
            >
              <input
                id="onboard-include-sample-data"
                name="includeSampleData"
                type="checkbox"
                checked={includeSampleData}
                onChange={(e) => setIncludeSampleData(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong className="font-semibold text-slate-900 block">
                  Populate with sample data
                </strong>
                Pre-load 5 products, stock alerts, competing wholesale suppliers, and sample self-pickup orders so you can explore immediately.
              </span>
            </label>

            {errorMsg && (
              <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              Create Business Account
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand Column */}
      <div className="lg:w-5/12 bg-slate-900 text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white font-bold text-lg">
              V
            </div>
            <span className="text-2xl font-bold tracking-tight">Vyapar</span>
          </div>

          <h1 className="mt-10 text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
            Connected B2B Supply Chain for Pakistan&apos;s Wholesale Trade
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
            Unite Retailers, Wholesalers, and Distributors on one transactional ledger. Manage inventory thresholds, reserve wholesale stock, and replenish warehouses via verified purchase orders.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4 border-t border-slate-800 pt-8">
          <div className="flex items-start gap-3">
            <Store className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white">For Retailers</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Track shop stock, get automatic shortage alerts, and submit wholesale reservations.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Building2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white">For Wholesalers</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Allocate stock for pickups, track gross profit, and replenish directly from distributors.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Truck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white">For Distributors</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Publish supply catalogues, manage incoming purchase orders, and dispatch shipments.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Auth Column */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          {/* Mode Tabs */}
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`flex-1 rounded-md py-2 text-sm font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`flex-1 rounded-md py-2 text-sm font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register Business
            </button>
          </div>

          {errorMsg && (
            <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="font-medium leading-relaxed">{errorMsg}</span>
              </div>
              {emailProviderDisabled && (
                <div className="pl-6 text-[11px] text-rose-800 space-y-1">
                  <p className="font-semibold">How to enable Email/Password in Firebase Console:</p>
                  <p>1. Open Firebase Console → Authentication → Sign-in method.</p>
                  <p>2. Click Add new provider → Email/Password → Enable → Save.</p>
                  <p>3. Or click "Continue with Google" below to register immediately.</p>
                </div>
              )}
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@business.com"
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setErrorMsg(null);
                      setResetSent(false);
                    }}
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors disabled:opacity-60"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign In to Vyapar
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <p className="block text-xs font-semibold text-slate-700 mb-2">
                  Account Role
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole('retailer')}
                    className={`flex items-center gap-2 rounded-lg border p-2.5 text-left transition-colors ${
                      role === 'retailer'
                        ? 'border-emerald-600 bg-emerald-50/70 text-slate-900'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <Store className="h-4 w-4 text-emerald-600 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900">Retailer</p>
                      <p className="text-[11px] text-slate-500">Shop</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('wholesaler')}
                    className={`flex items-center gap-2 rounded-lg border p-2.5 text-left transition-colors ${
                      role === 'wholesaler'
                        ? 'border-emerald-600 bg-emerald-50/70 text-slate-900'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <Warehouse className="h-4 w-4 text-slate-900 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900">Wholesaler</p>
                      <p className="text-[11px] text-slate-500">Warehouse</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('distributor')}
                    className={`flex items-center gap-2 rounded-lg border p-2.5 text-left transition-colors ${
                      role === 'distributor'
                        ? 'border-emerald-600 bg-emerald-50/70 text-slate-900'
                        : 'border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <Truck className="h-4 w-4 text-emerald-700 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900">Distributor</p>
                      <p className="text-[11px] text-slate-500">Supplier</p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="register-full-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    id="register-full-name"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="register-phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    id="register-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+92 300 1234567"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="register-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    id="register-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@business.com"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="register-password" className="block text-xs font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    id="register-password"
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 6 characters"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="register-business-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Business Name
                  </label>
                  <input
                    id="register-business-name"
                    name="businessName"
                    type="text"
                    autoComplete="organization"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={role === 'retailer' ? 'Retail shop name' : 'Wholesale company'}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="register-city" className="block text-xs font-medium text-slate-700 mb-1">
                    City
                  </label>
                  <input
                    id="register-city"
                    name="city"
                    type="text"
                    autoComplete="address-level2"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="register-address" className="block text-xs font-medium text-slate-700 mb-1">
                  Business Address
                </label>
                <input
                  id="register-address"
                  name="address"
                  type="text"
                  autoComplete="street-address"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Complete street address for self-pickup"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>

              <label
                htmlFor="register-include-sample-data"
                className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 cursor-pointer"
              >
                <input
                  id="register-include-sample-data"
                  name="includeSampleData"
                  type="checkbox"
                  checked={includeSampleData}
                  onChange={(e) => setIncludeSampleData(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  <strong className="font-semibold text-slate-900 block">
                    Populate with sample data
                  </strong>
                  Pre-load sample products, stock alerts, wholesale suppliers, and self-pickup orders on setup.
                </span>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors disabled:opacity-60"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Create {role === 'retailer' ? 'Retailer' : role === 'wholesaler' ? 'Wholesaler' : 'Distributor'} Account
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div className="flex items-center gap-2 text-slate-900">
                <KeyRound className="h-4 w-4 text-slate-700" />
                <h2 className="text-sm font-semibold">Reset Password</h2>
              </div>
              <p className="text-xs text-slate-600">
                Enter your registered email address to receive a Firebase password reset link.
              </p>
              <div>
                <label htmlFor="forgot-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@business.com"
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
                />
              </div>
              {resetSent && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Password reset link sent to {email}. Check your inbox.</span>
                </div>
              )}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Send Reset Link
                </button>
              </div>
            </form>
          )}

          {mode !== 'forgot' && (
            <div className="mt-6">
              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200 w-full" />
                <span className="bg-white px-3 text-xs text-slate-400 whitespace-nowrap">
                  or continue with
                </span>
                <div className="border-t border-slate-200 w-full" />
              </div>

              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={busy}
                className="mt-4 w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors disabled:opacity-60"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                Continue with Google
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
