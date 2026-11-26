import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { LIMITS, makeUniqueId, sanitizeString } from '../lib/validation';
import {
  BusinessProfile,
  DistributorListing,
  InventoryRecord,
  PurchaseOrderRecord,
  WholesalerListing,
} from '../types/vyapar';

export async function upsertDistributorListing(params: {
  business: BusinessProfile;
  inventoryItem: InventoryRecord;
  distributorPrice: number;
  minimumOrderQuantity: number;
  isPublished: boolean;
}): Promise<string> {
  const { business, inventoryItem } = params;
  if (business.businessType !== 'distributor') {
    throw new Error('Only distributors can manage distributor catalogue listings.');
  }
  if (params.distributorPrice <= 0 || !Number.isFinite(params.distributorPrice)) {
    throw new Error('Distributor price must be greater than zero.');
  }
  if (params.minimumOrderQuantity < 1 || !Number.isFinite(params.minimumOrderQuantity)) {
    throw new Error('Minimum order quantity must be at least 1.');
  }

  const listingId = `${business.businessId}__${inventoryItem.productId}`;
  const listingRef = doc(db, 'distributorListings', listingId);
  const invRef = doc(db, 'inventory', inventoryItem.inventoryId);

  let listingExists = false;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'distributorListings'), where('ownerId', '==', business.ownerId))
    );
    listingExists = existingSnap.docs.some((d) => d.id === listingId);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'distributorListings');
  }

  try {
    await runTransaction(db, async (tx) => {
      const invSnap = await tx.get(invRef);
      const listingSnap = listingExists ? await tx.get(listingRef) : null;

      if (!invSnap.exists()) {
        throw new Error('Distributor inventory record not found.');
      }
      const inv = invSnap.data() as InventoryRecord;
      const available = Math.max(0, inv.quantityOnHand - inv.reservedQuantity);

      if (listingSnap && listingSnap.exists()) {
        tx.update(listingRef, {
          distributorPrice: params.distributorPrice,
          minimumOrderQuantity: Math.floor(params.minimumOrderQuantity),
          availableQuantity: available,
          isPublished: params.isPublished,
          productName: inv.productName,
          brand: inv.brand,
          category: inv.category,
          imageUrl: inv.imageUrl,
          unit: inv.unit,
          distributorName: business.businessName,
          distributorCity: business.city,
          distributorAddress: business.address,
          distributorPhone: business.phone,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(listingRef, {
          listingId,
          distributorId: business.businessId,
          ownerId: business.ownerId,
          distributorName: business.businessName,
          distributorCity: business.city,
          distributorAddress: business.address,
          distributorPhone: business.phone,
          productId: inv.productId,
          productName: inv.productName,
          brand: inv.brand,
          category: inv.category,
          imageUrl: inv.imageUrl,
          unit: inv.unit,
          distributorInventoryId: inv.inventoryId,
          distributorPrice: params.distributorPrice,
          minimumOrderQuantity: Math.floor(params.minimumOrderQuantity),
          availableQuantity: available,
          reservedQuantity: 0,
          isPublished: params.isPublished,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('cannot be') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `distributorListings/${listingId}`);
  }

  return listingId;
}

export async function toggleDistributorListingPublished(
  listing: DistributorListing,
  nextPublished: boolean
): Promise<void> {
  const listingRef = doc(db, 'distributorListings', listing.listingId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(listingRef);
      if (!snap.exists()) {
        throw new Error('Distributor listing not found.');
      }
      tx.update(listingRef, {
        isPublished: nextPublished,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `distributorListings/${listing.listingId}`);
  }
}

export async function deleteDistributorProduct(
  inventoryItem: InventoryRecord,
  listing?: DistributorListing
): Promise<void> {
  if (inventoryItem.reservedQuantity > 0 || (listing && listing.reservedQuantity > 0)) {
    throw new Error('Cannot remove a product with active reserved purchase orders.');
  }
  try {
    if (listing) {
      await deleteDoc(doc(db, 'distributorListings', listing.listingId));
    }
    await deleteDoc(doc(db, 'inventory', inventoryItem.inventoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `inventory/${inventoryItem.inventoryId}`);
  }
}

export async function createPurchaseOrder(params: {
  wholesaler: BusinessProfile;
  listing: DistributorListing;
  quantity: number;
  notes?: string;
}): Promise<string> {
  const { wholesaler, listing, quantity } = params;
  if (wholesaler.businessType !== 'wholesaler') {
    throw new Error('Only wholesalers can create distributor purchase orders.');
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('Order quantity must be greater than zero.');
  }
  if (quantity < listing.minimumOrderQuantity) {
    throw new Error(
      `Minimum order quantity is ${listing.minimumOrderQuantity} ${listing.unit}.`
    );
  }

  const [freshListingSnap, distSnap] = await Promise.all([
    getDoc(doc(db, 'distributorListings', listing.listingId)).catch((err) =>
      handleFirestoreError(err, OperationType.GET, `distributorListings/${listing.listingId}`)
    ),
    getDoc(doc(db, 'businesses', listing.distributorId)).catch((err) =>
      handleFirestoreError(err, OperationType.GET, `businesses/${listing.distributorId}`)
    ),
  ]);

  if (!freshListingSnap.exists()) {
    throw new Error('Distributor listing no longer exists.');
  }
  if (!distSnap.exists()) {
    throw new Error('Distributor business not found.');
  }

  const freshListing = freshListingSnap.data() as DistributorListing;
  const distBiz = distSnap.data() as BusinessProfile;

  if (!freshListing.isPublished) {
    throw new Error('This distributor product is currently unpublished.');
  }
  if (!distBiz.isActive || !distBiz.isVerified) {
    throw new Error('This distributor is currently inactive.');
  }
  if (quantity > freshListing.availableQuantity) {
    throw new Error(
      `Only ${freshListing.availableQuantity} ${freshListing.unit} currently available from distributor.`
    );
  }

  const purchaseOrderId = makeUniqueId('po');
  const notifId = makeUniqueId('notif');
  const lineTotal = quantity * freshListing.distributorPrice;
  const cleanNotes = params.notes ? sanitizeString(params.notes, 300) : '';

  try {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'purchaseOrders', purchaseOrderId), {
        purchaseOrderId,
        wholesalerId: wholesaler.businessId,
        wholesalerOwnerId: wholesaler.ownerId,
        wholesalerName: wholesaler.businessName,
        wholesalerCity: wholesaler.city,
        wholesalerPhone: wholesaler.phone,
        distributorId: freshListing.distributorId,
        distributorOwnerId: freshListing.ownerId,
        distributorName: distBiz.businessName,
        distributorCity: distBiz.city,
        distributorAddress: distBiz.address,
        distributorPhone: distBiz.phone,
        items: [
          {
            productId: freshListing.productId,
            productName: freshListing.productName,
            brand: freshListing.brand,
            category: freshListing.category,
            imageUrl: freshListing.imageUrl,
            unit: freshListing.unit,
            quantity,
            receivedQuantity: 0,
            unitPrice: freshListing.distributorPrice,
            lineTotal,
            listingId: freshListing.listingId,
            distributorInventoryId: freshListing.distributorInventoryId,
          },
        ],
        totalAmount: lineTotal,
        receivedTotalAmount: 0,
        status: 'Pending',
        ...(cleanNotes ? { notes: cleanNotes } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        dispatchedAt: null,
        receivedAt: null,
      });

      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: freshListing.ownerId,
        title: sanitizeString(`New purchase order from ${wholesaler.businessName}`, LIMITS.NOTIF_TITLE_MAX),
        message: sanitizeString(
          `${wholesaler.businessName} ordered ${quantity} ${freshListing.unit} of ${freshListing.productName}.`,
          LIMITS.NOTIF_MSG_MAX
        ),
        type: 'po_placed',
        referenceId: purchaseOrderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `purchaseOrders/${purchaseOrderId}`);
  }

  return purchaseOrderId;
}

export async function acceptPurchaseOrder(purchaseOrderId: string): Promise<void> {
  const poRef = doc(db, 'purchaseOrders', purchaseOrderId);
  try {
    await runTransaction(db, async (tx) => {
      const poSnap = await tx.get(poRef);
      if (!poSnap.exists()) {
        throw new Error('Purchase order not found.');
      }
      const po = poSnap.data() as PurchaseOrderRecord;
      if (po.status !== 'Pending') {
        throw new Error(`Cannot accept purchase order in "${po.status}" status.`);
      }

      const item = po.items[0];
      const invRef = doc(db, 'inventory', item.distributorInventoryId);
      const listingRef = doc(db, 'distributorListings', item.listingId);
      const [invSnap, listingSnap] = await Promise.all([tx.get(invRef), tx.get(listingRef)]);

      if (!invSnap.exists() || !listingSnap.exists()) {
        throw new Error('Distributor inventory or listing record not found.');
      }

      const inv = invSnap.data() as InventoryRecord;
      const listing = listingSnap.data() as DistributorListing;
      const availableInv = inv.quantityOnHand - inv.reservedQuantity;

      if (item.quantity > availableInv || item.quantity > listing.availableQuantity) {
        throw new Error(
          `Insufficient distributor stock (${Math.min(availableInv, listing.availableQuantity)} ${item.unit} available, ${item.quantity} requested).`
        );
      }

      tx.update(poRef, {
        status: 'Accepted',
        updatedAt: serverTimestamp(),
      });

      tx.update(invRef, {
        reservedQuantity: inv.reservedQuantity + item.quantity,
        lastPoId: purchaseOrderId,
        updatedAt: serverTimestamp(),
      });

      tx.update(listingRef, {
        reservedQuantity: listing.reservedQuantity + item.quantity,
        availableQuantity: listing.availableQuantity - item.quantity,
        lastPoId: purchaseOrderId,
        updatedAt: serverTimestamp(),
      });

      const notifId = makeUniqueId('notif');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: po.wholesalerOwnerId,
        title: sanitizeString(`Purchase order accepted by ${po.distributorName}`, LIMITS.NOTIF_TITLE_MAX),
        message: sanitizeString(
          `PO #${purchaseOrderId.slice(-8)} for ${item.quantity} ${item.unit} of ${item.productName} has been accepted.`,
          LIMITS.NOTIF_MSG_MAX
        ),
        type: 'po_accepted',
        referenceId: purchaseOrderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Insufficient') ||
        error.message.includes('Cannot accept') ||
        error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${purchaseOrderId}`);
  }
}

export async function rejectPurchaseOrder(purchaseOrderId: string, notes?: string): Promise<void> {
  const poRef = doc(db, 'purchaseOrders', purchaseOrderId);
  try {
    await runTransaction(db, async (tx) => {
      const poSnap = await tx.get(poRef);
      if (!poSnap.exists()) {
        throw new Error('Purchase order not found.');
      }
      const po = poSnap.data() as PurchaseOrderRecord;
      if (po.status !== 'Pending') {
        throw new Error(`Cannot reject purchase order in "${po.status}" status.`);
      }
      const item = po.items[0];
      const cleanNotes = notes ? sanitizeString(notes, 300) : undefined;

      tx.update(poRef, {
        status: 'Rejected',
        ...(cleanNotes !== undefined ? { notes: cleanNotes } : {}),
        updatedAt: serverTimestamp(),
      });

      const notifId = makeUniqueId('notif');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: po.wholesalerOwnerId,
        title: sanitizeString(`Purchase order rejected by ${po.distributorName}`, LIMITS.NOTIF_TITLE_MAX),
        message: sanitizeString(
          `PO #${purchaseOrderId.slice(-8)} for ${item.quantity} ${item.unit} of ${item.productName} was rejected.`,
          LIMITS.NOTIF_MSG_MAX
        ),
        type: 'po_rejected',
        referenceId: purchaseOrderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Cannot reject') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${purchaseOrderId}`);
  }
}

export async function cancelPurchaseOrder(
  purchaseOrderId: string,
  actingRole: 'wholesaler' | 'distributor',
  notes?: string
): Promise<void> {
  const poRef = doc(db, 'purchaseOrders', purchaseOrderId);
  try {
    await runTransaction(db, async (tx) => {
      const poSnap = await tx.get(poRef);
      if (!poSnap.exists()) {
        throw new Error('Purchase order not found.');
      }
      const po = poSnap.data() as PurchaseOrderRecord;
      if (po.status !== 'Pending' && po.status !== 'Accepted') {
        throw new Error(`Cannot cancel purchase order in "${po.status}" status.`);
      }
      if (po.status === 'Pending' && actingRole !== 'wholesaler') {
        throw new Error('Distributors should reject pending purchase orders.');
      }

      const item = po.items[0];
      if (po.status === 'Accepted') {
        const invRef = doc(db, 'inventory', item.distributorInventoryId);
        const listingRef = doc(db, 'distributorListings', item.listingId);
        const isDistributorOwner = auth.currentUser?.uid === po.distributorOwnerId;

        if (isDistributorOwner) {
          const [invSnap, listingSnap] = await Promise.all([tx.get(invRef), tx.get(listingRef)]);
          if (!invSnap.exists() || !listingSnap.exists()) {
            throw new Error('Distributor inventory or listing not found.');
          }
          const inv = invSnap.data() as InventoryRecord;
          const listing = listingSnap.data() as DistributorListing;
          if (inv.reservedQuantity < item.quantity || listing.reservedQuantity < item.quantity) {
            throw new Error('Reserved stock mismatch prevents cancelling this purchase order.');
          }

          tx.update(invRef, {
            reservedQuantity: inv.reservedQuantity - item.quantity,
            lastPoId: purchaseOrderId,
            updatedAt: serverTimestamp(),
          });

          tx.update(listingRef, {
            reservedQuantity: listing.reservedQuantity - item.quantity,
            availableQuantity: listing.availableQuantity + item.quantity,
            lastPoId: purchaseOrderId,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(invRef, {
            reservedQuantity: increment(-item.quantity),
            lastPoId: purchaseOrderId,
            updatedAt: serverTimestamp(),
          });

          tx.update(listingRef, {
            reservedQuantity: increment(-item.quantity),
            availableQuantity: increment(item.quantity),
            lastPoId: purchaseOrderId,
            updatedAt: serverTimestamp(),
          });
        }
      }

      const cleanNotes = notes ? sanitizeString(notes, 300) : undefined;
      tx.update(poRef, {
        status: 'Cancelled',
        ...(cleanNotes !== undefined ? { notes: cleanNotes } : {}),
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Cannot cancel') ||
        error.message.includes('Distributors should') ||
        error.message.includes('mismatch') ||
        error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${purchaseOrderId}`);
  }
}

export async function dispatchPurchaseOrder(purchaseOrderId: string): Promise<void> {
  const poRef = doc(db, 'purchaseOrders', purchaseOrderId);
  try {
    await runTransaction(db, async (tx) => {
      const poSnap = await tx.get(poRef);
      if (!poSnap.exists()) {
        throw new Error('Purchase order not found.');
      }
      const po = poSnap.data() as PurchaseOrderRecord;
      if (po.status !== 'Accepted') {
        throw new Error(`Purchase order must be "Accepted" before dispatching.`);
      }

      const item = po.items[0];
      const invRef = doc(db, 'inventory', item.distributorInventoryId);
      const listingRef = doc(db, 'distributorListings', item.listingId);
      const [invSnap, listingSnap] = await Promise.all([tx.get(invRef), tx.get(listingRef)]);

      if (!invSnap.exists() || !listingSnap.exists()) {
        throw new Error('Distributor inventory or listing not found.');
      }

      const inv = invSnap.data() as InventoryRecord;
      const listing = listingSnap.data() as DistributorListing;

      if (
        inv.quantityOnHand < item.quantity ||
        inv.reservedQuantity < item.quantity ||
        listing.reservedQuantity < item.quantity
      ) {
        throw new Error('Distributor inventory mismatch prevents dispatch.');
      }

      tx.update(poRef, {
        status: 'Dispatched',
        dispatchedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(invRef, {
        quantityOnHand: inv.quantityOnHand - item.quantity,
        reservedQuantity: inv.reservedQuantity - item.quantity,
        lastPoId: purchaseOrderId,
        updatedAt: serverTimestamp(),
      });

      tx.update(listingRef, {
        reservedQuantity: listing.reservedQuantity - item.quantity,
        lastPoId: purchaseOrderId,
        updatedAt: serverTimestamp(),
      });

      const movId = makeUniqueId('mov_dist');
      tx.set(doc(db, 'stockMovements', movId), {
        movementId: movId,
        businessId: po.distributorId,
        ownerId: po.distributorOwnerId,
        productId: item.productId,
        productName: item.productName,
        unit: item.unit,
        movementType: 'distributor_dispatch',
        quantityChange: -item.quantity,
        referenceId: purchaseOrderId,
        createdAt: serverTimestamp(),
      });

      const notifId = makeUniqueId('notif');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: po.wholesalerOwnerId,
        title: sanitizeString(`Purchase order dispatched by ${po.distributorName}`, LIMITS.NOTIF_TITLE_MAX),
        message: sanitizeString(
          `${item.quantity} ${item.unit} of ${item.productName} is on the way. Confirm receipt once goods arrive to add to warehouse stock.`,
          LIMITS.NOTIF_MSG_MAX
        ),
        type: 'po_dispatched',
        referenceId: purchaseOrderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('must be') || error.message.includes('mismatch') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${purchaseOrderId}`);
  }
}

async function executeReceivePOTransaction(
  params: {
    purchaseOrderId: string;
    receivedQuantity: number;
    notes?: string;
  },
  whInvExists: boolean,
  whListingExists: boolean
): Promise<void> {
  const { purchaseOrderId, receivedQuantity } = params;
  const poRef = doc(db, 'purchaseOrders', purchaseOrderId);

  await runTransaction(db, async (tx) => {
    const poSnap = await tx.get(poRef);
    if (!poSnap.exists()) {
      throw new Error('Purchase order not found.');
    }
    const po = poSnap.data() as PurchaseOrderRecord;
    if (po.status !== 'Dispatched') {
      throw new Error(
        po.status === 'Received'
          ? 'Goods receipt has already been confirmed for this purchase order.'
          : `Goods receipt can only be confirmed for "Dispatched" orders (current: "${po.status}").`
      );
    }

    const item = po.items[0];
    if (receivedQuantity > item.quantity) {
      throw new Error(
        `Received quantity (${receivedQuantity}) cannot exceed ordered quantity (${item.quantity}).`
      );
    }

    const whInvId = `${po.wholesalerId}__${item.productId}`;
    const whInvRef = doc(db, 'inventory', whInvId);
    const whListingRef = doc(db, 'wholesalerListings', whInvId);

    const whInvSnap = whInvExists ? await tx.get(whInvRef) : null;
    const whListingSnap = whListingExists ? await tx.get(whListingRef) : null;

    const receivedTotalAmount = receivedQuantity * item.unitPrice;
    const cleanNotes = params.notes ? sanitizeString(params.notes, 300) : undefined;

    tx.update(poRef, {
      items: [
        {
          ...item,
          receivedQuantity,
        },
      ],
      receivedTotalAmount,
      status: 'Received',
      ...(cleanNotes !== undefined ? { notes: cleanNotes } : {}),
      receivedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (whInvSnap && whInvSnap.exists()) {
      const existingWhInv = whInvSnap.data() as InventoryRecord;
      const baseQty = Number.isFinite(existingWhInv.quantityOnHand) ? existingWhInv.quantityOnHand : 0;
      const baseReserved = Number.isFinite(existingWhInv.reservedQuantity) ? existingWhInv.reservedQuantity : 0;
      const nextQty = baseQty + receivedQuantity;
      tx.update(whInvRef, {
        quantityOnHand: nextQty,
        purchasePrice: item.unitPrice,
        lastPoId: purchaseOrderId,
        updatedAt: serverTimestamp(),
      });

      if (whListingSnap && whListingSnap.exists()) {
        tx.update(whListingRef, {
          warehouseAvailableQuantity: Math.max(0, nextQty - baseReserved),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      tx.set(whInvRef, {
        inventoryId: whInvId,
        businessId: po.wholesalerId,
        ownerId: po.wholesalerOwnerId,
        businessType: 'wholesaler',
        productId: item.productId,
        productName: item.productName,
        brand: item.brand,
        category: item.category,
        imageUrl: item.imageUrl,
        quantityOnHand: receivedQuantity,
        reservedQuantity: 0,
        unit: item.unit,
        minimumStock: 10,
        purchasePrice: item.unitPrice,
        sellingPrice: 0,
        lastPoId: purchaseOrderId,
        updatedAt: serverTimestamp(),
      });
    }

    const movId = makeUniqueId('mov_po');
    tx.set(doc(db, 'stockMovements', movId), {
      movementId: movId,
      businessId: po.wholesalerId,
      ownerId: po.wholesalerOwnerId,
      productId: item.productId,
      productName: item.productName,
      unit: item.unit,
      movementType: 'wholesale_purchase',
      quantityChange: receivedQuantity,
      referenceId: purchaseOrderId,
      createdAt: serverTimestamp(),
    });

    const notifId = makeUniqueId('notif');
    tx.set(doc(db, 'notifications', notifId), {
      notificationId: notifId,
      userId: po.distributorOwnerId,
      title: sanitizeString(`Goods receipt confirmed by ${po.wholesalerName}`, LIMITS.NOTIF_TITLE_MAX),
      message: sanitizeString(
        `${po.wholesalerName} confirmed receipt of ${receivedQuantity} ${item.unit} of ${item.productName}.`,
        LIMITS.NOTIF_MSG_MAX
      ),
      type: 'po_received',
      referenceId: purchaseOrderId,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  });
}

function isReceivePODomainError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes('cannot exceed') ||
      error.message.includes('already been confirmed') ||
      error.message.includes('only be confirmed') ||
      error.message.includes('must be greater') ||
      error.message.includes('not found'))
  );
}

function isDocMissingOrDenied(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'not-found' ||
    code === 'permission-denied' ||
    msg.includes('No document to update') ||
    msg.includes('Missing or insufficient permissions')
  );
}

export async function confirmPurchaseOrderReceived(params: {
  purchaseOrderId: string;
  receivedQuantity: number;
  notes?: string;
}): Promise<void> {
  const { purchaseOrderId, receivedQuantity } = params;
  if (!Number.isFinite(receivedQuantity) || receivedQuantity <= 0) {
    throw new Error('Received quantity must be greater than zero.');
  }

  const poRef = doc(db, 'purchaseOrders', purchaseOrderId);
  let knownWhInvExists: boolean | null = null;
  let knownWhListingExists: boolean | null = null;

  try {
    const prePoSnap = await getDoc(poRef);
    if (prePoSnap.exists()) {
      const prePo = prePoSnap.data() as PurchaseOrderRecord;
      const uid = auth.currentUser?.uid;
      if (uid && uid === prePo.wholesalerOwnerId) {
        const targetId = `${prePo.wholesalerId}__${prePo.items[0].productId}`;
        const [ownedInvSnap, ownedListSnap] = await Promise.all([
          getDocs(query(collection(db, 'inventory'), where('ownerId', '==', uid))),
          getDocs(query(collection(db, 'wholesalerListings'), where('ownerId', '==', uid))),
        ]);
        knownWhInvExists = ownedInvSnap.docs.some((d) => d.id === targetId);
        knownWhListingExists = ownedListSnap.docs.some((d) => d.id === targetId);
      }
    }
  } catch {
    knownWhInvExists = null;
    knownWhListingExists = null;
  }

  if (knownWhInvExists !== null && knownWhListingExists !== null) {
    try {
      await executeReceivePOTransaction(params, knownWhInvExists, knownWhListingExists);
      return;
    } catch (error) {
      if (isReceivePODomainError(error)) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${purchaseOrderId}`);
    }
  }

  try {
    await executeReceivePOTransaction(params, true, true);
  } catch (error) {
    if (isReceivePODomainError(error)) {
      throw error;
    }
    if (!isDocMissingOrDenied(error)) {
      handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${purchaseOrderId}`);
    }
    try {
      await executeReceivePOTransaction(params, true, false);
    } catch (secondError) {
      if (isReceivePODomainError(secondError)) {
        throw secondError;
      }
      if (!isDocMissingOrDenied(secondError)) {
        handleFirestoreError(secondError, OperationType.UPDATE, `purchaseOrders/${purchaseOrderId}`);
      }
      try {
        await executeReceivePOTransaction(params, false, false);
      } catch (thirdError) {
        if (isReceivePODomainError(thirdError)) {
          throw thirdError;
        }
        handleFirestoreError(thirdError, OperationType.UPDATE, `purchaseOrders/${purchaseOrderId}`);
      }
    }
  }
}
