import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AppNotification,
  BusinessProfile,
  DistributorListing,
  InventoryRecord,
  OrderRecord,
  Product,
  PurchaseOrderRecord,
  StockMovement,
  UserProfile,
  WholesalerListing,
} from '../types/vyapar';

function toMillis(ts: { toMillis?: () => number } | null | undefined): number {
  if (!ts || typeof ts.toMillis !== 'function') return Date.now();
  return ts.toMillis();
}

export function useVyaparData(
  userProfile: UserProfile | null,
  businessProfile: BusinessProfile | null
) {
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [myListings, setMyListings] = useState<WholesalerListing[]>([]);
  const [marketplaceListings, setMarketplaceListings] = useState<WholesalerListing[]>([]);
  const [wholesalers, setWholesalers] = useState<BusinessProfile[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [distributors, setDistributors] = useState<BusinessProfile[]>([]);
  const [distributorCatalog, setDistributorCatalog] = useState<DistributorListing[]>([]);
  const [myDistributorListings, setMyDistributorListings] = useState<DistributorListing[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderRecord[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userProfile || !businessProfile) {
      setInventory([]);
      setProducts([]);
      setMyListings([]);
      setMarketplaceListings([]);
      setWholesalers([]);
      setOrders([]);
      setDistributors([]);
      setDistributorCatalog([]);
      setMyDistributorListings([]);
      setPurchaseOrders([]);
      setStockMovements([]);
      setNotifications([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const uid = userProfile.uid;
    const activeBusinessId = businessProfile.businessId;
    const role = userProfile.role;
    const unsubs: Array<() => void> = [];
    let pendingInitial = 4;
    const markLoaded = () => {
      pendingInitial = Math.max(0, pendingInitial - 1);
      if (pendingInitial === 0) setLoading(false);
    };

    // Reset role-specific slices cleanly on workspace transitions
    setOrders([]);
    setPurchaseOrders([]);
    setMyListings([]);
    setMarketplaceListings([]);
    setWholesalers([]);
    setDistributors([]);
    setDistributorCatalog([]);
    setMyDistributorListings([]);

    // 1. Private business inventory
    unsubs.push(
      onSnapshot(
        query(collection(db, 'inventory'), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => d.data() as InventoryRecord)
            .filter((item) => item.businessId === activeBusinessId)
            .sort((a, b) => a.productName.localeCompare(b.productName));
          setInventory(rows);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'inventory')
      )
    );

    // 2. Shared active product catalog
    unsubs.push(
      onSnapshot(
        query(collection(db, 'products'), where('isActive', '==', true)),
        (snap) => {
          const rows = snap.docs
            .map((d) => d.data() as Product)
            .sort((a, b) => a.name.localeCompare(b.name));
          setProducts(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'products')
      )
    );

    // 3. Stock movements for active business
    unsubs.push(
      onSnapshot(
        query(collection(db, 'stockMovements'), where('ownerId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => d.data() as StockMovement)
            .filter((m) => m.businessId === activeBusinessId)
            .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
          setStockMovements(rows);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stockMovements')
      )
    );

    // 4. Notifications for current user
    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('userId', '==', uid)),
        (snap) => {
          const rows = snap.docs
            .map((d) => d.data() as AppNotification)
            .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
          setNotifications(rows);
          markLoaded();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    if (role === 'retailer') {
      // Retailer: reservations & orders placed by this retailer
      unsubs.push(
        onSnapshot(
          query(collection(db, 'orders'), where('retailerOwnerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as OrderRecord)
              .filter((o) => o.retailerId === activeBusinessId)
              .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
            setOrders(rows);
            markLoaded();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
        )
      );

      // Published wholesaler marketplace offers
      unsubs.push(
        onSnapshot(
          query(collection(db, 'wholesalerListings'), where('isPublished', '==', true)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as WholesalerListing)
              .sort((a, b) => a.wholesalePrice - b.wholesalePrice);
            setMarketplaceListings(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'wholesalerListings')
        )
      );

      // Verified wholesalers directory
      unsubs.push(
        onSnapshot(
          query(collection(db, 'businesses'), where('businessType', '==', 'wholesaler')),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as BusinessProfile)
              .filter((b) => b.isActive && b.isVerified)
              .sort((a, b) => a.businessName.localeCompare(b.businessName));
            setWholesalers(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'businesses')
        )
      );
    } else if (role === 'wholesaler') {
      // Wholesaler: incoming retailer reservations
      unsubs.push(
        onSnapshot(
          query(collection(db, 'orders'), where('wholesalerOwnerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as OrderRecord)
              .filter((o) => o.wholesalerId === activeBusinessId)
              .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
            setOrders(rows);
            markLoaded();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
        )
      );

      // Own published/unpublished wholesale offers
      unsubs.push(
        onSnapshot(
          query(collection(db, 'wholesalerListings'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as WholesalerListing)
              .filter((l) => l.wholesalerId === activeBusinessId)
              .sort((a, b) => a.productName.localeCompare(b.productName));
            setMyListings(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'wholesalerListings')
        )
      );

      // Registered distributors
      unsubs.push(
        onSnapshot(
          query(collection(db, 'businesses'), where('businessType', '==', 'distributor')),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as BusinessProfile)
              .filter((b) => b.isActive && b.isVerified)
              .sort((a, b) => a.businessName.localeCompare(b.businessName));
            setDistributors(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'businesses')
        )
      );

      // Published distributor supply catalogue
      unsubs.push(
        onSnapshot(
          query(collection(db, 'distributorListings'), where('isPublished', '==', true)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as DistributorListing)
              .sort((a, b) => a.distributorPrice - b.distributorPrice);
            setDistributorCatalog(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'distributorListings')
        )
      );

      // Wholesaler's outgoing purchase orders to distributors
      unsubs.push(
        onSnapshot(
          query(collection(db, 'purchaseOrders'), where('wholesalerOwnerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as PurchaseOrderRecord)
              .filter((po) => po.wholesalerId === activeBusinessId)
              .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
            setPurchaseOrders(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'purchaseOrders')
        )
      );
    } else if (role === 'distributor') {
      // Distributor: incoming purchase orders from wholesalers
      unsubs.push(
        onSnapshot(
          query(collection(db, 'purchaseOrders'), where('distributorOwnerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as PurchaseOrderRecord)
              .filter((po) => po.distributorId === activeBusinessId)
              .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
            setPurchaseOrders(rows);
            markLoaded();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'purchaseOrders')
        )
      );

      // Own distributor catalogue listings
      unsubs.push(
        onSnapshot(
          query(collection(db, 'distributorListings'), where('ownerId', '==', uid)),
          (snap) => {
            const rows = snap.docs
              .map((d) => d.data() as DistributorListing)
              .filter((l) => l.distributorId === activeBusinessId)
              .sort((a, b) => a.productName.localeCompare(b.productName));
            setMyDistributorListings(rows);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'distributorListings')
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [userProfile, businessProfile]);

  const markNotificationRead = async (notificationId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
    }
  };

  const markAllNotificationsRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    await Promise.all(unread.map((n) => markNotificationRead(n.notificationId)));
  };

  return {
    inventory,
    products,
    myListings,
    marketplaceListings,
    wholesalers,
    orders,
    distributors,
    distributorCatalog,
    myDistributorListings,
    purchaseOrders,
    stockMovements,
    notifications,
    loading,
    markNotificationRead,
    markAllNotificationsRead,
  };
}
