import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { BusinessProfile, InventoryRecord, WholesalerListing } from '../types/vyapar';

export function computeOrderableQuantity(listing: WholesalerListing): number {
  const listingRemaining = Math.max(0, listing.listingQuantityLimit - listing.reservedQuantity);
  const warehouseAvailable = Math.max(0, listing.warehouseAvailableQuantity);
  return Math.min(listingRemaining, warehouseAvailable);
}

export async function upsertWholesalerListing(params: {
  business: BusinessProfile;
  warehouseItem: InventoryRecord;
  wholesalePrice: number;
  minimumOrderQuantity: number;
  listingQuantityLimit: number;
  isPublished: boolean;
}): Promise<string> {
  const { business, warehouseItem } = params;
  if (business.businessType !== 'wholesaler') {
    throw new Error('Only wholesalers can publish marketplace listings.');
  }
  if (params.wholesalePrice <= 0 || !Number.isFinite(params.wholesalePrice)) {
    throw new Error('Wholesale price must be greater than zero.');
  }
  if (params.minimumOrderQuantity < 1 || !Number.isFinite(params.minimumOrderQuantity)) {
    throw new Error('Minimum order quantity must be at least 1.');
  }
  if (params.listingQuantityLimit < 0 || !Number.isFinite(params.listingQuantityLimit)) {
    throw new Error('Listing quantity limit cannot be negative.');
  }

  const listingId = `${business.businessId}__${warehouseItem.productId}`;
  const listingRef = doc(db, 'wholesalerListings', listingId);
  const warehouseRef = doc(db, 'inventory', warehouseItem.inventoryId);

  let listingExists = false;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'wholesalerListings'), where('ownerId', '==', business.ownerId))
    );
    listingExists = existingSnap.docs.some((d) => d.id === listingId);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'wholesalerListings');
  }

  try {
    await runTransaction(db, async (tx) => {
      const invSnap = await tx.get(warehouseRef);
      const listingSnap = listingExists ? await tx.get(listingRef) : null;

      if (!invSnap.exists()) {
        throw new Error('Warehouse inventory item not found.');
      }
      const inv = invSnap.data() as InventoryRecord;
      const warehouseAvailable = Math.max(0, inv.quantityOnHand - inv.reservedQuantity);

      if (listingSnap && listingSnap.exists()) {
        const existingListing = listingSnap.data() as WholesalerListing;
        if (params.listingQuantityLimit < existingListing.reservedQuantity) {
          throw new Error(
            `Listing limit (${params.listingQuantityLimit}) cannot be lower than reserved quantity (${existingListing.reservedQuantity}).`
          );
        }

        tx.update(listingRef, {
          wholesalePrice: params.wholesalePrice,
          minimumOrderQuantity: Math.floor(params.minimumOrderQuantity),
          listingQuantityLimit: Math.floor(params.listingQuantityLimit),
          warehouseAvailableQuantity: warehouseAvailable,
          isPublished: params.isPublished,
          productName: inv.productName,
          brand: inv.brand,
          category: inv.category,
          imageUrl: inv.imageUrl,
          unit: inv.unit,
          wholesalerName: business.businessName,
          wholesalerCity: business.city,
          wholesalerAddress: business.address,
          wholesalerPhone: business.phone,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(listingRef, {
          listingId,
          wholesalerId: business.businessId,
          ownerId: business.ownerId,
          wholesalerName: business.businessName,
          wholesalerCity: business.city,
          wholesalerAddress: business.address,
          wholesalerPhone: business.phone,
          productId: inv.productId,
          productName: inv.productName,
          brand: inv.brand,
          category: inv.category,
          imageUrl: inv.imageUrl,
          unit: inv.unit,
          warehouseInventoryId: inv.inventoryId,
          wholesalePrice: params.wholesalePrice,
          minimumOrderQuantity: Math.floor(params.minimumOrderQuantity),
          listingQuantityLimit: Math.floor(params.listingQuantityLimit),
          reservedQuantity: 0,
          warehouseAvailableQuantity: warehouseAvailable,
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
    handleFirestoreError(error, OperationType.WRITE, `wholesalerListings/${listingId}`);
  }

  return listingId;
}

export async function toggleListingPublishedStatus(
  listing: WholesalerListing,
  nextPublished: boolean
): Promise<void> {
  const listingRef = doc(db, 'wholesalerListings', listing.listingId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(listingRef);
      if (!snap.exists()) {
        throw new Error('Listing not found.');
      }
      tx.update(listingRef, {
        isPublished: nextPublished,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `wholesalerListings/${listing.listingId}`);
  }
}

export async function deleteWholesalerListing(listing: WholesalerListing): Promise<void> {
  if (listing.reservedQuantity > 0) {
    throw new Error('Cannot delete a listing that has active reserved orders.');
  }
  try {
    await deleteDoc(doc(db, 'wholesalerListings', listing.listingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `wholesalerListings/${listing.listingId}`);
  }
}
