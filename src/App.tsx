import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  AppRoute,
  AppShell,
  DistributorRoute,
  RetailerRoute,
  WholesalerRoute,
} from './components/common/AppShell';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ProductFormModal } from './components/inventory/ProductFormModal';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider, useToast } from './contexts/ToastContext';
import { useVyaparData } from './hooks/useVyaparData';
import { AuthPage } from './pages/auth/AuthPage';
import { DistributorCatalogPage } from './pages/distributor/DistributorCatalogPage';
import { DistributorDashboard } from './pages/distributor/DistributorDashboard';
import { DistributorOrdersPage } from './pages/distributor/DistributorOrdersPage';
import { FindWholesalersPage } from './pages/retailer/FindWholesalersPage';
import { MarketplacePage } from './pages/retailer/MarketplacePage';
import { PurchaseHistoryPage } from './pages/retailer/PurchaseHistoryPage';
import { RetailerDashboard } from './pages/retailer/RetailerDashboard';
import { RetailerInventoryPage } from './pages/retailer/RetailerInventoryPage';
import { RetailerOrdersPage } from './pages/retailer/RetailerOrdersPage';
import { StockAlertsPage } from './pages/retailer/StockAlertsPage';
import { SettingsPage } from './pages/shared/SettingsPage';
import { DistributorsPage } from './pages/wholesaler/DistributorsPage';
import { IncomingOrdersPage } from './pages/wholesaler/IncomingOrdersPage';
import { MyProductsPage } from './pages/wholesaler/MyProductsPage';
import { OrderManagementPage } from './pages/wholesaler/OrderManagementPage';
import { ProductListingsPage } from './pages/wholesaler/ProductListingsPage';
import { PurchaseOrdersPage } from './pages/wholesaler/PurchaseOrdersPage';
import { WarehouseInventoryPage } from './pages/wholesaler/WarehouseInventoryPage';
import { WholesalerDashboard } from './pages/wholesaler/WholesalerDashboard';
import { extractFriendlyError } from './lib/validation';
import { logoutUser, switchUserRoleWorkspace } from './services/authService';
import {
  seedDistributorSampleData,
  seedRetailerSampleData,
  seedWholesalerSampleData,
} from './services/seedService';
import { UserRole } from './types/vyapar';

const RETAILER_ROUTES: RetailerRoute[] = [
  'dashboard',
  'inventory',
  'alerts',
  'wholesalers',
  'marketplace',
  'orders',
  'history',
  'settings',
];

const WHOLESALER_ROUTES: WholesalerRoute[] = [
  'dashboard',
  'warehouse',
  'products',
  'listings',
  'incoming',
  'orders',
  'distributors',
  'purchaseOrders',
  'settings',
];

const DISTRIBUTOR_ROUTES: DistributorRoute[] = [
  'dashboard',
  'catalog',
  'orders',
  'settings',
];

function VyaparWorkspace() {
  const { firebaseUser, userProfile, businessProfile, authReady, needsOnboarding, refreshProfile } =
    useAuth();
  const { showToast } = useToast();

  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [marketplaceSearch, setMarketplaceSearch] = useState('');
  const [marketplaceWholesalerId, setMarketplaceWholesalerId] = useState('All');
  const [distributorSearch, setDistributorSearch] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);

  const data = useVyaparData(userProfile, businessProfile);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
        <p className="text-sm font-medium text-slate-600">Loading Vyapar workspace...</p>
      </div>
    );
  }

  if (!firebaseUser || needsOnboarding || !userProfile || !businessProfile) {
    return <AuthPage />;
  }

  const role = userProfile.role;

  // Strict role-based route guard
  const safeRoute: AppRoute =
    role === 'retailer'
      ? RETAILER_ROUTES.includes(route as RetailerRoute)
        ? (route as RetailerRoute)
        : 'dashboard'
      : role === 'wholesaler'
      ? WHOLESALER_ROUTES.includes(route as WholesalerRoute)
        ? (route as WholesalerRoute)
        : 'dashboard'
      : DISTRIBUTOR_ROUTES.includes(route as DistributorRoute)
      ? (route as DistributorRoute)
      : 'dashboard';

  const handleNavigate = (nextRoute: AppRoute) => {
    if (role === 'retailer' && !RETAILER_ROUTES.includes(nextRoute as RetailerRoute)) {
      setRoute('dashboard');
      return;
    }
    if (role === 'wholesaler' && !WHOLESALER_ROUTES.includes(nextRoute as WholesalerRoute)) {
      setRoute('dashboard');
      return;
    }
    if (role === 'distributor' && !DISTRIBUTOR_ROUTES.includes(nextRoute as DistributorRoute)) {
      setRoute('dashboard');
      return;
    }
    if (nextRoute === 'marketplace' && safeRoute !== 'alerts' && safeRoute !== 'wholesalers') {
      setMarketplaceSearch('');
      setMarketplaceWholesalerId('All');
    }
    if (nextRoute === 'distributors' && safeRoute !== 'warehouse' && safeRoute !== 'dashboard') {
      setDistributorSearch('');
    }
    setRoute(nextRoute);
  };

  const handleFindSuppliers = (productName: string) => {
    setMarketplaceWholesalerId('All');
    setMarketplaceSearch(productName);
    setRoute('marketplace');
  };

  const handleBrowseWholesaler = (wholesalerId: string) => {
    setMarketplaceSearch('');
    setMarketplaceWholesalerId(wholesalerId);
    setRoute('marketplace');
  };

  const handleReplenishFromDistributor = (productName: string) => {
    setDistributorSearch(productName);
    setRoute('distributors');
  };

  const handleLogout = async () => {
    await logoutUser();
    setRoute('dashboard');
    showToast('Signed out', 'info');
  };

  const handleLoadSampleData = async () => {
    if (seeding) return;
    setSeeding(true);
    try {
      if (role === 'retailer') {
        await seedRetailerSampleData(businessProfile);
        showToast(
          'Sample shop & marketplace data loaded',
          'success',
          'Added 5 shop items, 3 wholesale suppliers, 12 marketplace offers, and 3 sample reservations.'
        );
      } else if (role === 'wholesaler') {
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

  const handleSwitchRole = async (targetRole: UserRole) => {
    if (switchingRole || targetRole === userProfile.role) return;
    setSwitchingRole(true);
    try {
      const { businessProfile: nextBiz, isNewWorkspace } = await switchUserRoleWorkspace({
        userProfile,
        currentBusiness: businessProfile,
        targetRole,
      });

      if (isNewWorkspace) {
        try {
          if (targetRole === 'retailer') {
            await seedRetailerSampleData(nextBiz);
          } else if (targetRole === 'wholesaler') {
            await seedWholesalerSampleData(nextBiz);
          } else {
            await seedDistributorSampleData(nextBiz);
          }
        } catch (seedErr) {
          showToast(
            'Workspace created, sample data incomplete',
            'info',
            extractFriendlyError(seedErr)
          );
        }
      }

      await refreshProfile();
      setQuickAddOpen(false);
      setRoute('dashboard');
      const roleTitle =
        targetRole === 'wholesaler'
          ? 'Wholesaler Dashboard'
          : targetRole === 'distributor'
          ? 'Distributor Dashboard'
          : 'Retailer Dashboard';
      showToast(`Switched to ${roleTitle}`, 'success', nextBiz.businessName);
    } catch (err) {
      showToast('Could not switch workspace', 'error', extractFriendlyError(err));
    } finally {
      setSwitchingRole(false);
    }
  };

  const lowStockCount =
    role === 'retailer'
      ? data.inventory.filter((i) => i.quantityOnHand <= i.minimumStock).length
      : role === 'wholesaler'
      ? data.inventory.filter(
          (i) => i.quantityOnHand <= 0 || (i.minimumStock > 0 && i.quantityOnHand <= i.minimumStock)
        ).length
      : 0;

  const pendingOrdersCount =
    role === 'distributor'
      ? data.purchaseOrders.filter((po) => po.status === 'Pending').length
      : data.orders.filter((o) => o.status === 'Pending').length;

  const dispatchedPoCount =
    role === 'wholesaler'
      ? data.purchaseOrders.filter((po) => po.status === 'Dispatched').length
      : 0;

  return (
    <AppShell
      userProfile={userProfile}
      businessProfile={businessProfile}
      activeRoute={safeRoute}
      onNavigate={handleNavigate}
      onSwitchRole={handleSwitchRole}
      switchingRole={switchingRole}
      onLogout={handleLogout}
      notifications={data.notifications}
      onMarkRead={data.markNotificationRead}
      onMarkAllRead={data.markAllNotificationsRead}
      lowStockCount={lowStockCount}
      pendingOrdersCount={pendingOrdersCount}
      dispatchedPoCount={dispatchedPoCount}
    >
      {role === 'retailer' && (
        <>
          {safeRoute === 'dashboard' && (
            <RetailerDashboard
              inventory={data.inventory}
              orders={data.orders}
              wholesalersCount={data.wholesalers.length}
              loading={data.loading}
              seeding={seeding}
              onNavigate={handleNavigate}
              onOpenAddProduct={() => setQuickAddOpen(true)}
              onFindSuppliers={handleFindSuppliers}
              onLoadSampleData={() => void handleLoadSampleData()}
            />
          )}
          {safeRoute === 'inventory' && (
            <RetailerInventoryPage
              business={businessProfile}
              inventory={data.inventory}
              catalogProducts={data.products}
              stockMovements={data.stockMovements}
              loading={data.loading}
              onFindSuppliers={handleFindSuppliers}
            />
          )}
          {safeRoute === 'alerts' && (
            <StockAlertsPage
              inventory={data.inventory}
              loading={data.loading}
              onFindSuppliers={handleFindSuppliers}
            />
          )}
          {safeRoute === 'wholesalers' && (
            <FindWholesalersPage
              wholesalers={data.wholesalers}
              listings={data.marketplaceListings}
              loading={data.loading}
              seeding={seeding}
              onBrowseWholesaler={handleBrowseWholesaler}
              onLoadSampleData={() => void handleLoadSampleData()}
            />
          )}
          {safeRoute === 'marketplace' && (
            <MarketplacePage
              retailer={businessProfile}
              listings={data.marketplaceListings}
              wholesalers={data.wholesalers}
              loading={data.loading}
              seeding={seeding}
              initialSearch={marketplaceSearch}
              initialWholesalerId={marketplaceWholesalerId}
              onOrderPlaced={() => setRoute('orders')}
              onLoadSampleData={() => void handleLoadSampleData()}
            />
          )}
          {safeRoute === 'orders' && (
            <RetailerOrdersPage
              orders={data.orders}
              loading={data.loading}
              onBrowseMarketplace={() => handleNavigate('marketplace')}
            />
          )}
          {safeRoute === 'history' && (
            <PurchaseHistoryPage
              orders={data.orders}
              stockMovements={data.stockMovements}
              loading={data.loading}
            />
          )}
          {safeRoute === 'settings' && (
            <SettingsPage onSwitchRole={handleSwitchRole} switchingRole={switchingRole} />
          )}
        </>
      )}

      {role === 'wholesaler' && (
        <>
          {safeRoute === 'dashboard' && (
            <WholesalerDashboard
              inventory={data.inventory}
              listings={data.myListings}
              orders={data.orders}
              purchaseOrders={data.purchaseOrders}
              loading={data.loading}
              seeding={seeding}
              onNavigate={handleNavigate}
              onOpenAddProduct={() => setQuickAddOpen(true)}
              onReplenish={handleReplenishFromDistributor}
              onLoadSampleData={() => void handleLoadSampleData()}
            />
          )}
          {safeRoute === 'warehouse' && (
            <WarehouseInventoryPage
              business={businessProfile}
              inventory={data.inventory}
              catalogProducts={data.products}
              listings={data.myListings}
              stockMovements={data.stockMovements}
              loading={data.loading}
              onReplenish={handleReplenishFromDistributor}
            />
          )}
          {safeRoute === 'products' && (
            <MyProductsPage
              business={businessProfile}
              inventory={data.inventory}
              catalogProducts={data.products}
              listings={data.myListings}
              loading={data.loading}
            />
          )}
          {safeRoute === 'listings' && (
            <ProductListingsPage
              business={businessProfile}
              inventory={data.inventory}
              listings={data.myListings}
              loading={data.loading}
              onGoToWarehouse={() => handleNavigate('warehouse')}
            />
          )}
          {safeRoute === 'incoming' && (
            <IncomingOrdersPage
              orders={data.orders}
              inventory={data.inventory}
              loading={data.loading}
            />
          )}
          {safeRoute === 'orders' && (
            <OrderManagementPage
              orders={data.orders}
              inventory={data.inventory}
              stockMovements={data.stockMovements}
              loading={data.loading}
            />
          )}
          {safeRoute === 'distributors' && (
            <DistributorsPage
              wholesaler={businessProfile}
              distributors={data.distributors}
              catalog={data.distributorCatalog}
              loading={data.loading}
              seeding={seeding}
              initialSearch={distributorSearch}
              onPurchaseOrderCreated={() => setRoute('purchaseOrders')}
              onLoadSampleData={() => void handleLoadSampleData()}
            />
          )}
          {safeRoute === 'purchaseOrders' && (
            <PurchaseOrdersPage
              purchaseOrders={data.purchaseOrders}
              loading={data.loading}
              onBrowseDistributors={() => handleNavigate('distributors')}
            />
          )}
          {safeRoute === 'settings' && (
            <SettingsPage onSwitchRole={handleSwitchRole} switchingRole={switchingRole} />
          )}
        </>
      )}

      {role === 'distributor' && (
        <>
          {safeRoute === 'dashboard' && (
            <DistributorDashboard
              inventory={data.inventory}
              listings={data.myDistributorListings}
              purchaseOrders={data.purchaseOrders}
              loading={data.loading}
              seeding={seeding}
              onNavigate={handleNavigate}
              onOpenAddProduct={() => setQuickAddOpen(true)}
              onLoadSampleData={() => void handleLoadSampleData()}
            />
          )}
          {safeRoute === 'catalog' && (
            <DistributorCatalogPage
              business={businessProfile}
              inventory={data.inventory}
              catalogProducts={data.products}
              listings={data.myDistributorListings}
              loading={data.loading}
            />
          )}
          {safeRoute === 'orders' && (
            <DistributorOrdersPage
              purchaseOrders={data.purchaseOrders}
              loading={data.loading}
            />
          )}
          {safeRoute === 'settings' && (
            <SettingsPage onSwitchRole={handleSwitchRole} switchingRole={switchingRole} />
          )}
        </>
      )}

      <ProductFormModal
        open={quickAddOpen}
        business={businessProfile}
        catalogProducts={data.products}
        onClose={() => setQuickAddOpen(false)}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <VyaparWorkspace />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
