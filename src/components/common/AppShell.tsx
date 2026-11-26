import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Boxes,
  Building2,
  ClipboardList,
  History,
  Inbox,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { AppNotification, BusinessProfile, UserProfile, UserRole } from '../../types/vyapar';
import { formatTimestamp } from '../../lib/validation';

export type RetailerRoute =
  | 'dashboard'
  | 'inventory'
  | 'alerts'
  | 'wholesalers'
  | 'marketplace'
  | 'orders'
  | 'history'
  | 'settings';

export type WholesalerRoute =
  | 'dashboard'
  | 'warehouse'
  | 'products'
  | 'listings'
  | 'incoming'
  | 'orders'
  | 'distributors'
  | 'purchaseOrders'
  | 'settings';

export type DistributorRoute = 'dashboard' | 'catalog' | 'orders' | 'settings';

export type AppRoute = RetailerRoute | WholesalerRoute | DistributorRoute;

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface AppShellProps {
  userProfile: UserProfile;
  businessProfile: BusinessProfile;
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onSwitchRole: (targetRole: UserRole) => Promise<void>;
  switchingRole?: boolean;
  onLogout: () => Promise<void>;
  notifications: AppNotification[];
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  lowStockCount?: number;
  pendingOrdersCount?: number;
  dispatchedPoCount?: number;
  children: React.ReactNode;
}

const ROLE_TABS: Array<{
  role: UserRole;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { role: 'retailer', label: 'Retailer', icon: Store },
  { role: 'wholesaler', label: 'Wholesaler', icon: Warehouse },
  { role: 'distributor', label: 'Distributor', icon: Truck },
];

export function AppShell({
  userProfile,
  businessProfile,
  activeRoute,
  onNavigate,
  onSwitchRole,
  switchingRole = false,
  onLogout,
  notifications,
  onMarkRead,
  onMarkAllRead,
  lowStockCount = 0,
  pendingOrdersCount = 0,
  dispatchedPoCount = 0,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const role = userProfile.role;

  const navItems: NavItem[] =
    role === 'retailer'
      ? [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'inventory', label: 'My Inventory', icon: Boxes },
          {
            id: 'alerts',
            label: 'Stock Alerts',
            icon: AlertTriangle,
            badge: lowStockCount > 0 ? lowStockCount : undefined,
          },
          { id: 'wholesalers', label: 'Find Wholesalers', icon: Building2 },
          { id: 'marketplace', label: 'Marketplace', icon: Store },
          {
            id: 'orders',
            label: 'My Orders',
            icon: ShoppingBag,
            badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
          },
          { id: 'history', label: 'Purchase History', icon: History },
          { id: 'settings', label: 'Settings', icon: Settings },
        ]
      : role === 'wholesaler'
      ? [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          {
            id: 'warehouse',
            label: 'Warehouse Inventory',
            icon: Warehouse,
            badge: lowStockCount > 0 ? lowStockCount : undefined,
          },
          { id: 'products', label: 'My Products', icon: Package },
          { id: 'listings', label: 'Product Listings', icon: Tag },
          {
            id: 'incoming',
            label: 'Incoming Orders',
            icon: Inbox,
            badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
          },
          { id: 'orders', label: 'Order Management', icon: ClipboardList },
          { id: 'distributors', label: 'Distributors', icon: Truck },
          {
            id: 'purchaseOrders',
            label: 'Purchase Orders',
            icon: ShoppingCart,
            badge: dispatchedPoCount > 0 ? dispatchedPoCount : undefined,
          },
          { id: 'settings', label: 'Settings', icon: Settings },
        ]
      : [
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'catalog', label: 'Supply Catalogue', icon: Package },
          {
            id: 'orders',
            label: 'Purchase Orders',
            icon: ClipboardList,
            badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
          },
          { id: 'settings', label: 'Settings', icon: Settings },
        ];

  const activeNav = navItems.find((item) => item.id === activeRoute) || navItems[0];
  const unreadNotifs = notifications.filter((n) => !n.isRead);

  const businessLabel =
    role === 'retailer'
      ? 'Retailer Shop'
      : role === 'wholesaler'
      ? 'Wholesale Warehouse'
      : 'Distributor Hub';

  const portalTitle =
    role === 'retailer'
      ? 'Retailer Portal'
      : role === 'wholesaler'
      ? 'Wholesaler Portal'
      : 'Distributor Portal';

  const handleSelectNav = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800">
        <div className="flex h-16 items-center px-6 border-b border-slate-800">
          <button
            type="button"
            onClick={() => handleSelectNav('dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-sm">
              V
            </div>
            <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
              Vyapar
            </span>
          </button>
        </div>

        <div className="px-4 py-4 border-b border-slate-800/80 space-y-3">
          <div className="px-1">
            <p className="text-xs font-medium text-emerald-400">{businessLabel}</p>
            <p className="mt-0.5 text-sm font-semibold text-white truncate">
              {businessProfile.businessName}
            </p>
            <p className="mt-0.5 text-xs text-slate-400 truncate">
              {businessProfile.city}
            </p>
          </div>

          <div
            className="grid grid-cols-3 gap-1 rounded-lg bg-slate-800/90 p-1"
            role="group"
            aria-label="Switch dashboard workspace"
          >
            {ROLE_TABS.map((tab) => {
              const isCurrent = role === tab.role;
              return (
                <button
                  key={tab.role}
                  type="button"
                  disabled={switchingRole || isCurrent}
                  onClick={() => void onSwitchRole(tab.role)}
                  className={`inline-flex items-center justify-center rounded-md px-1.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white disabled:opacity-60'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeRoute;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-xs font-mono tabular-nums ${
                      isActive
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-800 text-emerald-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button
            type="button"
            onClick={() => void onLogout()}
            className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative flex w-72 max-w-full flex-col bg-slate-900 text-slate-100 h-full">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-sm">
                  V
                </div>
                <span className="text-lg font-bold text-white">Vyapar</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="px-4 py-3.5 border-b border-slate-800 space-y-2.5">
              <div className="px-1">
                <p className="text-xs font-medium text-emerald-400">{businessLabel}</p>
                <p className="text-sm font-semibold text-white truncate">
                  {businessProfile.businessName}
                </p>
                <p className="text-xs text-slate-400 truncate">{businessProfile.city}</p>
              </div>

              <div
                className="grid grid-cols-3 gap-1 rounded-lg bg-slate-800/90 p-1"
                role="group"
                aria-label="Switch dashboard workspace"
              >
                {ROLE_TABS.map((tab) => {
                  const isCurrent = role === tab.role;
                  return (
                    <button
                      key={tab.role}
                      type="button"
                      disabled={switchingRole || isCurrent}
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void onSwitchRole(tab.role);
                      }}
                      className={`inline-flex items-center justify-center rounded-md px-1.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        isCurrent
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:text-white disabled:opacity-60'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = item.id === activeRoute;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-xs font-mono tabular-nums text-emerald-400">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => void onLogout()}
                className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap">
                {portalTitle}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            <div
              className="hidden md:inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
              role="group"
              aria-label="Switch role dashboard"
            >
              {ROLE_TABS.map((tab) => {
                const Icon = tab.icon;
                const isCurrent = role === tab.role;
                return (
                  <button
                    key={tab.role}
                    type="button"
                    disabled={switchingRole || isCurrent}
                    onClick={() => void onSwitchRole(tab.role)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isCurrent
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-60'
                    }`}
                  >
                    {switchingRole && !isCurrent ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                    ) : (
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isCurrent ? 'text-white' : 'text-emerald-600'
                        }`}
                      />
                    )}
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifs.length > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadNotifs.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 z-50 rounded-xl border border-slate-200 bg-white shadow-xl">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                      <span className="text-sm font-semibold text-slate-900">
                        Notifications
                      </span>
                      {unreadNotifs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => void onMarkAllRead()}
                          className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          No notifications yet. Order updates and low-stock alerts appear here.
                        </div>
                      ) : (
                        notifications.slice(0, 15).map((notif) => (
                          <button
                            key={notif.notificationId}
                            type="button"
                            onClick={() => {
                              if (!notif.isRead) {
                                void onMarkRead(notif.notificationId);
                              }
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                              notif.isRead ? 'bg-white' : 'bg-emerald-50/40'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900">
                                {notif.title}
                              </p>
                              {!notif.isRead && (
                                <span className="text-[11px] font-medium text-emerald-700 shrink-0">
                                  New
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-600 leading-snug">
                              {notif.message}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-400">
                              {formatTimestamp(notif.createdAt)}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden sm:flex flex-col items-end text-right">
              <span className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                {userProfile.fullName}
              </span>
              <span className="text-[11px] text-slate-500 whitespace-nowrap">
                {userProfile.email}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
