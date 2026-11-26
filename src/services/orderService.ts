import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { LIMITS, makeUniqueId, sanitizeString } from '../lib/validation';
import {
  BusinessProfile,
  InventoryRecord,
  OrderRecord,
  WholesalerListing,
} from '../types/vyapar';
import { createDeduplicatedLowStockNotification } from './inventoryService';
import { computeOrderableQuantity } from './listingService';

export async function placeSelfPickupOrder(params: {
  retailer: BusinessProfile;
  listing: WholesalerListing;
  quantity: number;
  note?: string;
}): Promise<string> {
  const { retailer, listing, quantity } = params;
  if (retailer.businessType !== 'retailer') {
    throw new Error('Only retailers can place marketplace reservations.');
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('Reservation quantity must be greater than zero.');
  }
  if (quantity < listing.minimumOrderQuantity) {
    throw new Error(
      `Minimum order quantity is ${listing.minimumOrderQuantity} ${listing.unit}.`
    );
  }
  if (!listing.isPublished) {
    throw new Error('This product listing is currently unpublished.');
  }

  const [freshListingSnap, wholesalerSnap] = await Promise.all([
    getDoc(doc(db, 'wholesalerListings', listing.listingId)).catch((err) =>
      handleFirestoreError(err, OperationType.GET, `wholesalerListings/${listing.listingId}`)
    ),
    getDoc(doc(db, 'businesses', listing.wholesalerId)).catch((err) =>
      handleFirestoreError(err, OperationType.GET, `businesses/${listing.wholesalerId}`)
    ),
  ]);

  if (!freshListingSnap.exists()) {
    throw new Error('This listing is no longer available.');
  }
  if (!wholesalerSnap.exists()) {
    throw new Error('Wholesaler account not found.');
  }

  const freshListing = freshListingSnap.data() as WholesalerListing;
  const wholesalerBiz = wholesalerSnap.data() as BusinessProfile;

  if (!freshListing.isPublished) {
    throw new Error('Wholesaler has unpublished this listing.');
  }
  if (!wholesalerBiz.isActive || !wholesalerBiz.isVerified) {
    throw new Error('This wholesaler is currently inactive.');
  }

  const orderableQty = computeOrderableQuantity(freshListing);
  if (quantity > orderableQty) {
    throw new Error(
      orderableQty <= 0
        ? 'This product is currently out of stock at this wholesaler.'
        : 'Requested quantity exceeds wholesaler available allocation.'
    );
  }

  const orderId = makeUniqueId('ord');
  const notifId = makeUniqueId('notif');
  const lineTotal = quantity * freshListing.wholesalePrice;
  const cleanNote = params.note ? sanitizeString(params.note, 300) : '';

  const batch = writeBatch(db);
  batch.set(doc(db, 'orders', orderId), {
    orderId,
    retailerId: retailer.businessId,
    retailerOwnerId: retailer.ownerId,
    retailerName: retailer.businessName,
    retailerCity: retailer.city,
    retailerPhone: retailer.phone,
    wholesalerId: freshListing.wholesalerId,
    wholesalerOwnerId: freshListing.ownerId,
    wholesalerName: wholesalerBiz.businessName,
    wholesalerCity: wholesalerBiz.city,
    wholesalerAddress: wholesalerBiz.address,
    wholesalerPhone: wholesalerBiz.phone,
    items: [
      {
        productId: freshListing.productId,
        productName: freshListing.productName,
        brand: freshListing.brand,
        category: freshListing.category,
        imageUrl: freshListing.imageUrl,
        unit: freshListing.unit,
        quantity,
        requestedQuantity: quantity,
        unitPrice: freshListing.wholesalePrice,
        lineTotal,
        listingId: freshListing.listingId,
        warehouseInventoryId: freshListing.warehouseInventoryId,
      },
    ],
    totalAmount: lineTotal,
    fulfillmentMethod: 'self_pickup',
    status: 'Pending',
    ...(cleanNote ? { note: cleanNote } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    collectedAt: null,
  });

  batch.set(doc(db, 'notifications', notifId), {
    notificationId: notifId,
    userId: freshListing.ownerId,
    title: sanitizeString(`New reservation request from ${retailer.businessName}`, LIMITS.NOTIF_TITLE_MAX),
    message: sanitizeString(
      `${retailer.businessName} requested ${quantity} ${freshListing.unit} of ${freshListing.productName}.`,
      LIMITS.NOTIF_MSG_MAX
    ),
    type: 'order_placed',
    referenceId: orderId,
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }

  return orderId;
}

export async function acceptOrder(
  orderId: string,
  options?: {
    acceptedQuantity?: number;
    expiryHours?: number;
    expiryMinutes?: number;
    note?: string;
  }
): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);

  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Reservation order not found.');
      }
      const order = orderSnap.data() as OrderRecord;
      if (order.status !== 'Pending') {
        throw new Error(`Cannot accept order because its status is already "${order.status}".`);
      }

      const item = order.items[0];
      const requestedQty = item.requestedQuantity ?? item.quantity;
      const acceptedQty =
        options?.acceptedQuantity !== undefined ? options.acceptedQuantity : requestedQty;

      if (!Number.isFinite(acceptedQty) || acceptedQty <= 0) {
        throw new Error('Accepted quantity must be greater than zero.');
      }
      if (acceptedQty > requestedQty) {
        throw new Error(
          `Accepted quantity (${acceptedQty}) cannot exceed requested quantity (${requestedQty}).`
        );
      }

      const warehouseInvRef = doc(db, 'inventory', item.warehouseInventoryId);
      const listingRef = doc(db, 'wholesalerListings', item.listingId);

      const [warehouseSnap, listingSnap] = await Promise.all([
        tx.get(warehouseInvRef),
        tx.get(listingRef),
      ]);

      if (!warehouseSnap.exists()) {
        throw new Error('Warehouse inventory record not found.');
      }
      if (!listingSnap.exists()) {
        throw new Error('Product listing record not found.');
      }

      const warehouseInv = warehouseSnap.data() as InventoryRecord;
      const listing = listingSnap.data() as WholesalerListing;

      const availableWarehouse = warehouseInv.quantityOnHand - warehouseInv.reservedQuantity;
      const remainingListingLimit = listing.listingQuantityLimit - listing.reservedQuantity;

      if (acceptedQty > availableWarehouse) {
        throw new Error(
          `Insufficient available warehouse stock (${availableWarehouse} ${item.unit} available, ${acceptedQty} requested).`
        );
      }
      if (acceptedQty > remainingListingLimit) {
        throw new Error(
          `Insufficient remaining listing allocation (${remainingListingLimit} ${item.unit} left, ${acceptedQty} requested).`
        );
      }

      const isPartial = acceptedQty < requestedQty;
      const nextStatus = isPartial ? 'Partially Accepted' : 'Accepted';
      const newWarehouseReserved = warehouseInv.reservedQuantity + acceptedQty;
      const newListingReserved = listing.reservedQuantity + acceptedQty;
      const newWarehouseAvailable = Math.max(0, warehouseInv.quantityOnHand - newWarehouseReserved);

      const expiryMs =
        options?.expiryMinutes && options.expiryMinutes > 0
          ? options.expiryMinutes * 60 * 1000
          : (options?.expiryHours && options.expiryHours > 0 ? options.expiryHours : 48) *
            3600 *
            1000;
      const expiresAt = Timestamp.fromMillis(Date.now() + expiryMs);
      const cleanNote = options?.note ? sanitizeString(options.note, 300) : undefined;

      if (isPartial) {
        const newLineTotal = acceptedQty * item.unitPrice;
        tx.update(orderRef, {
          items: [
            {
              ...item,
              quantity: acceptedQty,
              requestedQuantity: requestedQty,
              lineTotal: newLineTotal,
            },
          ],
          totalAmount: newLineTotal,
          status: nextStatus,
          expiresAt,
          ...(cleanNote !== undefined ? { note: cleanNote } : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(orderRef, {
          status: nextStatus,
          expiresAt,
          ...(cleanNote !== undefined ? { note: cleanNote } : {}),
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(warehouseInvRef, {
        reservedQuantity: newWarehouseReserved,
        lastOrderId: orderId,
        updatedAt: serverTimestamp(),
      });

      tx.update(listingRef, {
        reservedQuantity: newListingReserved,
        warehouseAvailableQuantity: newWarehouseAvailable,
        lastOrderId: orderId,
        updatedAt: serverTimestamp(),
      });

      const notifId = makeUniqueId('notif');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: order.retailerOwnerId,
        title: sanitizeString(
          isPartial
            ? `Reservation partially accepted by ${order.wholesalerName}`
            : `Reservation accepted by ${order.wholesalerName}`,
          LIMITS.NOTIF_TITLE_MAX
        ),
        message: sanitizeString(
          isPartial
            ? `${order.wholesalerName} allocated ${acceptedQty} of ${requestedQty} ${item.unit} of ${item.productName}. Pickup at ${order.wholesalerAddress}.`
            : `Your reservation for ${acceptedQty} ${item.unit} of ${item.productName} has been accepted. Pickup at ${order.wholesalerAddress}.`,
          LIMITS.NOTIF_MSG_MAX
        ),
        type: isPartial ? 'order_partial' : 'order_accepted',
        referenceId: orderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Insufficient') ||
        error.message.includes('Cannot accept') ||
        error.message.includes('Accepted quantity') ||
        error.message.includes('greater than zero') ||
        error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function rejectOrder(orderId: string, note?: string): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Order not found.');
      }
      const order = orderSnap.data() as OrderRecord;
      if (order.status !== 'Pending') {
        throw new Error(`Cannot reject order in "${order.status}" status.`);
      }
      const item = order.items[0];
      const cleanNote = note ? sanitizeString(note, 300) : undefined;
      tx.update(orderRef, {
        status: 'Rejected',
        ...(cleanNote !== undefined ? { note: cleanNote } : {}),
        updatedAt: serverTimestamp(),
      });

      const notifId = makeUniqueId('notif');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: order.retailerOwnerId,
        title: sanitizeString(`Reservation rejected by ${order.wholesalerName}`, LIMITS.NOTIF_TITLE_MAX),
        message: sanitizeString(
          `Your request for ${item.quantity} ${item.unit} of ${item.productName} was rejected.${cleanNote ? ` Reason: ${cleanNote}` : ''}`,
          LIMITS.NOTIF_MSG_MAX
        ),
        type: 'order_rejected',
        referenceId: orderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Cannot reject') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function markOrderReadyForCollection(orderId: string): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Order not found.');
      }
      const order = orderSnap.data() as OrderRecord;
      if (order.status !== 'Accepted' && order.status !== 'Partially Accepted') {
        throw new Error(
          `Order must be "Accepted" or "Partially Accepted" before marking Ready for Pickup.`
        );
      }
      const item = order.items[0];
      tx.update(orderRef, {
        status: 'Ready for Collection',
        updatedAt: serverTimestamp(),
      });

      const notifId = makeUniqueId('notif');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: order.retailerOwnerId,
        title: sanitizeString(`Reservation ready for pickup`, LIMITS.NOTIF_TITLE_MAX),
        message: sanitizeString(
          `${order.wholesalerName} prepared ${item.quantity} ${item.unit} of ${item.productName} for self-pickup at ${order.wholesalerAddress}.`,
          LIMITS.NOTIF_MSG_MAX
        ),
        type: 'order_ready',
        referenceId: orderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('must be') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

async function executeCollectionTransaction(
  orderId: string,
  retailerInventoryExists: boolean
): Promise<{
  wholesalerOwnerId: string;
  productId: string;
  productName: string;
  newWhQty: number;
  minimumStock: number;
  unit: string;
}> {
  const orderRef = doc(db, 'orders', orderId);

  return runTransaction(db, async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists()) {
      throw new Error('Order not found.');
    }
    const order = orderSnap.data() as OrderRecord;

    if (order.status !== 'Ready for Collection') {
      throw new Error(
        order.status === 'Collected'
          ? 'Collection has already been confirmed for this order. No duplicate stock changes occurred.'
          : `Order cannot be collected from "${order.status}" status.`
      );
    }

    const item = order.items[0];
    const warehouseInvRef = doc(db, 'inventory', item.warehouseInventoryId);
    const listingRef = doc(db, 'wholesalerListings', item.listingId);
    const retailerInvId = `${order.retailerId}__${item.productId}`;
    const retailerInvRef = doc(db, 'inventory', retailerInvId);

    const [warehouseSnap, listingSnap] = await Promise.all([
      tx.get(warehouseInvRef),
      tx.get(listingRef),
    ]);

    if (!warehouseSnap.exists()) {
      throw new Error('Warehouse inventory record not found.');
    }
    if (!listingSnap.exists()) {
      throw new Error('Product listing record not found.');
    }

    const warehouseInv = warehouseSnap.data() as InventoryRecord;
    const listing = listingSnap.data() as WholesalerListing;

    if (warehouseInv.quantityOnHand < item.quantity) {
      throw new Error('Warehouse physical inventory is lower than order quantity.');
    }
    if (warehouseInv.reservedQuantity < item.quantity || listing.reservedQuantity < item.quantity) {
      throw new Error('Reserved stock mismatch detected. Cannot confirm collection.');
    }

    const newWhQty = warehouseInv.quantityOnHand - item.quantity;
    const newWhReserved = warehouseInv.reservedQuantity - item.quantity;
    const newListingReserved = listing.reservedQuantity - item.quantity;
    const newWhAvailable = Math.max(0, newWhQty - newWhReserved);

    const unitCostAtSale = Math.max(0, warehouseInv.purchasePrice || 0);
    const costTotal = unitCostAtSale * item.quantity;
    const grossProfit = order.totalAmount - costTotal;

    tx.update(orderRef, {
      status: 'Collected',
      collectedAt: serverTimestamp(),
      unitCostAtSale,
      costTotal,
      grossProfit,
      updatedAt: serverTimestamp(),
    });

    tx.update(warehouseInvRef, {
      quantityOnHand: newWhQty,
      reservedQuantity: newWhReserved,
      lastOrderId: orderId,
      updatedAt: serverTimestamp(),
    });

    tx.update(listingRef, {
      reservedQuantity: newListingReserved,
      warehouseAvailableQuantity: newWhAvailable,
      lastOrderId: orderId,
      updatedAt: serverTimestamp(),
    });

    if (retailerInventoryExists) {
      tx.update(retailerInvRef, {
        quantityOnHand: increment(item.quantity),
        lastOrderId: orderId,
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.set(retailerInvRef, {
        inventoryId: retailerInvId,
        businessId: order.retailerId,
        ownerId: order.retailerOwnerId,
        businessType: 'retailer',
        productId: item.productId,
        productName: item.productName,
        brand: item.brand,
        category: item.category,
        imageUrl: item.imageUrl,
        quantityOnHand: item.quantity,
        reservedQuantity: 0,
        unit: item.unit,
        minimumStock: 5,
        purchasePrice: item.unitPrice,
        sellingPrice: 0,
        lastOrderId: orderId,
        updatedAt: serverTimestamp(),
      });
    }

    const whMovId = makeUniqueId('mov_wh');
    tx.set(doc(db, 'stockMovements', whMovId), {
      movementId: whMovId,
      businessId: order.wholesalerId,
      ownerId: order.wholesalerOwnerId,
      productId: item.productId,
      productName: item.productName,
      unit: item.unit,
      movementType: 'wholesale_dispatch',
      quantityChange: -item.quantity,
      referenceId: orderId,
      createdAt: serverTimestamp(),
    });

    const retMovId = makeUniqueId('mov_ret');
    tx.set(doc(db, 'stockMovements', retMovId), {
      movementId: retMovId,
      businessId: order.retailerId,
      ownerId: order.retailerOwnerId,
      productId: item.productId,
      productName: item.productName,
      unit: item.unit,
      movementType: 'retail_restock',
      quantityChange: item.quantity,
      referenceId: orderId,
      createdAt: serverTimestamp(),
    });

    const notifId = makeUniqueId('notif');
    tx.set(doc(db, 'notifications', notifId), {
      notificationId: notifId,
      userId: order.retailerOwnerId,
      title: sanitizeString(`Pickup completed & stock synced`, LIMITS.NOTIF_TITLE_MAX),
      message: sanitizeString(
        `${item.quantity} ${item.unit} of ${item.productName} added to your shop inventory automatically.`,
        LIMITS.NOTIF_MSG_MAX
      ),
      type: 'order_collected',
      referenceId: orderId,
      isRead: false,
      createdAt: serverTimestamp(),
    });

    return {
      wholesalerOwnerId: order.wholesalerOwnerId,
      productId: item.productId,
      productName: item.productName,
      newWhQty,
      minimumStock: warehouseInv.minimumStock || 0,
      unit: item.unit,
    };
  });
}

function isCollectionDomainError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes('already been confirmed') ||
      error.message.includes('cannot be collected') ||
      error.message.includes('Insufficient') ||
      error.message.includes('lower than order quantity') ||
      error.message.includes('mismatch') ||
      error.message.includes('not found'))
  );
}

export async function confirmOrderCollection(orderId: string): Promise<void> {
  let knownRetailerInventoryExists: boolean | null = null;
  try {
    const orderSnap = await getDoc(doc(db, 'orders', orderId));
    if (orderSnap.exists()) {
      const order = orderSnap.data() as OrderRecord;
      const uid = auth.currentUser?.uid;
      if (uid && uid === order.retailerOwnerId) {
        const targetInvId = `${order.retailerId}__${order.items[0].productId}`;
        const ownedInvSnap = await getDocs(
          query(collection(db, 'inventory'), where('ownerId', '==', uid))
        );
        knownRetailerInventoryExists = ownedInvSnap.docs.some((d) => d.id === targetInvId);
      }
    }
  } catch {
    knownRetailerInventoryExists = null;
  }

  let result: Awaited<ReturnType<typeof executeCollectionTransaction>> | null = null;

  if (knownRetailerInventoryExists !== null) {
    try {
      result = await executeCollectionTransaction(orderId, knownRetailerInventoryExists);
    } catch (error) {
      if (isCollectionDomainError(error)) {
        throw error;
      }
      handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
    }
  } else {
    try {
      result = await executeCollectionTransaction(orderId, true);
    } catch (error) {
      const code = (error as { code?: string })?.code;
      const msg = error instanceof Error ? error.message : String(error);
      if (
        code === 'not-found' ||
        code === 'permission-denied' ||
        msg.includes('No document to update') ||
        msg.includes('Missing or insufficient permissions')
      ) {
        try {
          result = await executeCollectionTransaction(orderId, false);
        } catch (retryError) {
          if (isCollectionDomainError(retryError)) {
            throw retryError;
          }
          handleFirestoreError(retryError, OperationType.UPDATE, `orders/${orderId}`);
        }
      } else {
        if (isCollectionDomainError(error)) {
          throw error;
        }
        handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
      }
    }
  }

  if (result && result.newWhQty <= result.minimumStock && (result.minimumStock > 0 || result.newWhQty <= 0)) {
    await createDeduplicatedLowStockNotification({
      userId: result.wholesalerOwnerId,
      role: 'wholesaler',
      productId: result.productId,
      productName: result.productName,
      quantityOnHand: result.newWhQty,
      minimumStock: result.minimumStock,
      unit: result.unit,
    });
  }
}

export async function cancelOrder(
  orderId: string,
  actingRole: 'retailer' | 'wholesaler',
  note?: string
): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Order not found.');
      }
      const order = orderSnap.data() as OrderRecord;

      const isAccepted = order.status === 'Accepted' || order.status === 'Partially Accepted';
      if (order.status !== 'Pending' && !isAccepted) {
        throw new Error(`Order cannot be cancelled from "${order.status}" status.`);
      }
      if (order.status === 'Pending' && actingRole !== 'retailer') {
        throw new Error('Wholesalers should reject pending orders rather than cancel them.');
      }

      const item = order.items[0];
      const cleanNote = note ? sanitizeString(note, 300) : undefined;

      if (isAccepted) {
        const warehouseInvRef = doc(db, 'inventory', item.warehouseInventoryId);
        const listingRef = doc(db, 'wholesalerListings', item.listingId);
        const isWholesalerOwner = auth.currentUser?.uid === order.wholesalerOwnerId;

        if (isWholesalerOwner) {
          const [warehouseSnap, listingSnap] = await Promise.all([
            tx.get(warehouseInvRef),
            tx.get(listingRef),
          ]);

          if (!warehouseSnap.exists() || !listingSnap.exists()) {
            throw new Error('Linked warehouse inventory or listing record not found.');
          }

          const warehouseInv = warehouseSnap.data() as InventoryRecord;
          const listing = listingSnap.data() as WholesalerListing;

          if (
            warehouseInv.reservedQuantity < item.quantity ||
            listing.reservedQuantity < item.quantity
          ) {
            throw new Error('Reserved stock mismatch prevents cancelling this reservation.');
          }

          const newWhReserved = warehouseInv.reservedQuantity - item.quantity;
          const newListingReserved = listing.reservedQuantity - item.quantity;
          const newWhAvailable = Math.max(0, warehouseInv.quantityOnHand - newWhReserved);

          tx.update(warehouseInvRef, {
            reservedQuantity: newWhReserved,
            lastOrderId: orderId,
            updatedAt: serverTimestamp(),
          });

          tx.update(listingRef, {
            reservedQuantity: newListingReserved,
            warehouseAvailableQuantity: newWhAvailable,
            lastOrderId: orderId,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(warehouseInvRef, {
            reservedQuantity: increment(-item.quantity),
            lastOrderId: orderId,
            updatedAt: serverTimestamp(),
          });

          tx.update(listingRef, {
            reservedQuantity: increment(-item.quantity),
            warehouseAvailableQuantity: increment(item.quantity),
            lastOrderId: orderId,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(orderRef, {
        status: 'Cancelled',
        ...(cleanNote !== undefined ? { note: cleanNote } : {}),
        updatedAt: serverTimestamp(),
      });

      const recipientUid =
        actingRole === 'retailer' ? order.wholesalerOwnerId : order.retailerOwnerId;
      const actorName = actingRole === 'retailer' ? order.retailerName : order.wholesalerName;
      const notifId = makeUniqueId('notif');

      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: recipientUid,
        title: sanitizeString(`Reservation cancelled by ${actorName}`, LIMITS.NOTIF_TITLE_MAX),
        message: sanitizeString(
          `${actorName} cancelled reservation for ${item.quantity} ${item.unit} of ${item.productName}.${isAccepted ? ' Reserved stock was released.' : ''}`,
          LIMITS.NOTIF_MSG_MAX
        ),
        type: 'order_cancelled',
        referenceId: orderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('cannot be') ||
        error.message.includes('Wholesalers should') ||
        error.message.includes('mismatch') ||
        error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function expireOrder(orderId: string): Promise<void> {
  const orderRef = doc(db, 'orders', orderId);
  try {
    await runTransaction(db, async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Reservation not found.');
      }
      const order = orderSnap.data() as OrderRecord;
      if (order.status !== 'Accepted' && order.status !== 'Partially Accepted') {
        throw new Error(`Only active accepted reservations can expire (current: "${order.status}").`);
      }
      if (!order.expiresAt) {
        throw new Error('This reservation does not have an expiration timestamp.');
      }
      if (Date.now() < order.expiresAt.toMillis()) {
        throw new Error('This reservation has not reached its expiration time yet.');
      }

      const item = order.items[0];
      const warehouseInvRef = doc(db, 'inventory', item.warehouseInventoryId);
      const listingRef = doc(db, 'wholesalerListings', item.listingId);
      const isWholesalerOwner = auth.currentUser?.uid === order.wholesalerOwnerId;

      tx.update(orderRef, {
        status: 'Expired',
        updatedAt: serverTimestamp(),
      });

      if (isWholesalerOwner) {
        const [warehouseSnap, listingSnap] = await Promise.all([
          tx.get(warehouseInvRef),
          tx.get(listingRef),
        ]);

        if (!warehouseSnap.exists() || !listingSnap.exists()) {
          throw new Error('Linked warehouse inventory or listing record not found.');
        }

        const warehouseInv = warehouseSnap.data() as InventoryRecord;
        const listing = listingSnap.data() as WholesalerListing;

        if (
          warehouseInv.reservedQuantity < item.quantity ||
          listing.reservedQuantity < item.quantity
        ) {
          throw new Error('Reserved stock mismatch prevents expiring this reservation.');
        }

        const newWhReserved = warehouseInv.reservedQuantity - item.quantity;
        const newListingReserved = listing.reservedQuantity - item.quantity;
        const newWhAvailable = Math.max(0, warehouseInv.quantityOnHand - newWhReserved);

        tx.update(warehouseInvRef, {
          reservedQuantity: newWhReserved,
          lastOrderId: orderId,
          updatedAt: serverTimestamp(),
        });

        tx.update(listingRef, {
          reservedQuantity: newListingReserved,
          warehouseAvailableQuantity: newWhAvailable,
          lastOrderId: orderId,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(warehouseInvRef, {
          reservedQuantity: increment(-item.quantity),
          lastOrderId: orderId,
          updatedAt: serverTimestamp(),
        });

        tx.update(listingRef, {
          reservedQuantity: increment(-item.quantity),
          warehouseAvailableQuantity: increment(item.quantity),
          lastOrderId: orderId,
          updatedAt: serverTimestamp(),
        });
      }

      const currentUid = auth.currentUser?.uid;
      const recipientUid =
        currentUid === order.wholesalerOwnerId
          ? order.retailerOwnerId
          : order.wholesalerOwnerId;

      const notifId = makeUniqueId('notif');
      tx.set(doc(db, 'notifications', notifId), {
        notificationId: notifId,
        userId: recipientUid,
        title: sanitizeString(`Reservation expired: ${item.productName}`, LIMITS.NOTIF_TITLE_MAX),
        message: sanitizeString(
          `Reservation #${orderId.slice(-8)} for ${item.quantity} ${item.unit} of ${item.productName} expired and allocated stock was released.`,
          LIMITS.NOTIF_MSG_MAX
        ),
        type: 'order_expired',
        referenceId: orderId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('expire') ||
        error.message.includes('expiration') ||
        error.message.includes('not found'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function sanitizeOrderNote(note: string): Promise<string> {
  return sanitizeString(note, Math.min(300, LIMITS.ADDRESS_MAX));
}
