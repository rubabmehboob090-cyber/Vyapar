import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  isValidImageUrl,
  LIMITS,
  makeProductId,
  makeUniqueId,
  sanitizeString,
} from '../lib/validation';
import {
  BusinessProfile,
  DistributorListing,
  InventoryRecord,
  MovementType,
  Product,
  UserRole,
} from '../types/vyapar';

export interface SaveInventoryInput {
  productId?: string;
  name: string;
  brand: string;
  category: string;
  unit: string;
  imageUrl: string;
  quantityOnHand: number;
  minimumStock: number;
  purchasePrice: number;
  sellingPrice: number;
}

export async function createDeduplicatedLowStockNotification(params: {
  userId: string;
  role?: UserRole;
  productId: string;
  productName: string;
  quantityOnHand: number;
  minimumStock: number;
  unit: string;
}): Promise<void> {
  if (params.quantityOnHand > params.minimumStock) return;
  if (params.role === 'wholesaler' && params.minimumStock <= 0 && params.quantityOnHand > 0) return;

  try {
    const existingSnap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', params.userId))
    );
    const alreadyUnread = existingSnap.docs.some((d) => {
      const data = d.data();
      return (
        data.type === 'low_stock' &&
        data.referenceId === params.productId &&
        data.isRead === false
      );
    });
    if (alreadyUnread) {
      return;
    }

    const notifId = makeUniqueId('notif');
    const isOut = params.quantityOnHand <= 0;
    const actionHint =
      params.role === 'wholesaler'
        ? 'Browse distributors to create a purchase order.'
        : 'Search wholesalers to restock.';
    const batch = writeBatch(db);
    batch.set(doc(db, 'notifications', notifId), {
      notificationId: notifId,
      userId: params.userId,
      title: sanitizeString(
        isOut ? `Out of stock: ${params.productName}` : `Low stock alert: ${params.productName}`,
        LIMITS.NOTIF_TITLE_MAX
      ),
      message: sanitizeString(
        isOut
          ? `${params.productName} is out of stock (0 ${params.unit}). ${actionHint}`
          : `${params.productName} is at ${params.quantityOnHand} ${params.unit} (minimum: ${params.minimumStock} ${params.unit}). ${actionHint}`,
        LIMITS.NOTIF_MSG_MAX
      ),
      type: 'low_stock',
      referenceId: params.productId,
      isRead: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch {
    // Low-stock banner/table is always live-computed from inventory; notification is supplementary
  }
}

export async function addInventoryProduct(
  business: BusinessProfile,
  input: SaveInventoryInput
): Promise<string> {
  const name = sanitizeString(input.name, LIMITS.NAME_MAX);
  const brand = sanitizeString(input.brand || '', LIMITS.BRAND_MAX);
  const category = sanitizeString(input.category || 'General', LIMITS.CATEGORY_MAX);
  const unit = sanitizeString(input.unit, LIMITS.UNIT_MAX);
  const imageUrl = sanitizeString(input.imageUrl || '', LIMITS.IMAGE_URL_MAX);

  if (!name || !unit) {
    throw new Error('Product name and unit are required.');
  }
  if (!isValidImageUrl(imageUrl)) {
    throw new Error('Please enter a valid http/https image URL or choose a preset image.');
  }
  if (input.quantityOnHand < 0 || !Number.isFinite(input.quantityOnHand)) {
    throw new Error('Quantity cannot be negative.');
  }
  if (input.minimumStock < 0 || !Number.isFinite(input.minimumStock)) {
    throw new Error('Minimum stock level cannot be negative.');
  }
  if (input.purchasePrice < 0 || input.sellingPrice < 0) {
    throw new Error('Prices cannot be negative.');
  }

  const nameLower = name.toLowerCase();
  const brandLower = brand.toLowerCase();
  const unitLower = unit.toLowerCase();

  let resolvedProductId = input.productId;
  let productExists = false;

  if (resolvedProductId) {
    try {
      const pSnap = await getDoc(doc(db, 'products', resolvedProductId));
      productExists = pSnap.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `products/${resolvedProductId}`);
    }
  }

  if (!resolvedProductId) {
    try {
      const matchSnap = await getDocs(
        query(collection(db, 'products'), where('isActive', '==', true))
      );
      const exactMatch = matchSnap.docs.find((d) => {
        const data = d.data() as Product;
        return (
          data.nameLower === nameLower &&
          data.unitLower === unitLower &&
          data.brandLower === brandLower
        );
      });
      if (exactMatch) {
        resolvedProductId = exactMatch.id;
        productExists = true;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'products');
    }
  }

  if (!resolvedProductId) {
    resolvedProductId = makeProductId(name, brand, unit);
    try {
      const existingById = await getDoc(doc(db, 'products', resolvedProductId));
      productExists = existingById.exists();
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `products/${resolvedProductId}`);
    }
  }

  const inventoryId = `${business.businessId}__${resolvedProductId}`;
  try {
    const invListSnap = await getDocs(
      query(collection(db, 'inventory'), where('ownerId', '==', business.ownerId))
    );
    if (invListSnap.docs.some((d) => d.id === inventoryId)) {
      throw new Error(
        `"${name}" (${unit}) already exists in your inventory. Edit the existing record instead of adding a duplicate.`
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, 'inventory');
  }

  const minStock = Math.max(0, input.minimumStock || 0);
  const batch = writeBatch(db);

  if (!productExists) {
    batch.set(doc(db, 'products', resolvedProductId), {
      productId: resolvedProductId,
      name,
      nameLower,
      brand,
      brandLower,
      category,
      unit,
      unitLower,
      imageUrl,
      isActive: true,
      createdBy: business.ownerId,
      createdAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'inventory', inventoryId), {
    inventoryId,
    businessId: business.businessId,
    ownerId: business.ownerId,
    businessType: business.businessType,
    productId: resolvedProductId,
    productName: name,
    brand,
    category,
    imageUrl,
    quantityOnHand: input.quantityOnHand,
    reservedQuantity: 0,
    unit,
    minimumStock: minStock,
    purchasePrice: input.purchasePrice || 0,
    sellingPrice: input.sellingPrice || 0,
    updatedAt: serverTimestamp(),
  });

  if (input.quantityOnHand > 0) {
    const movementId = makeUniqueId('mov');
    batch.set(doc(db, 'stockMovements', movementId), {
      movementId,
      businessId: business.businessId,
      ownerId: business.ownerId,
      productId: resolvedProductId,
      productName: name,
      unit,
      movementType: 'initial_stock' as MovementType,
      quantityChange: input.quantityOnHand,
      referenceId: inventoryId,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `inventory/${inventoryId}`);
  }

  if (
    (business.businessType === 'retailer' && input.quantityOnHand <= minStock) ||
    (business.businessType === 'wholesaler' && minStock > 0 && input.quantityOnHand <= minStock)
  ) {
    await createDeduplicatedLowStockNotification({
      userId: business.ownerId,
      role: business.businessType,
      productId: resolvedProductId,
      productName: name,
      quantityOnHand: input.quantityOnHand,
      minimumStock: minStock,
      unit,
    });
  }

  return inventoryId;
}

export async function updateInventoryProduct(
  business: BusinessProfile,
  inventoryId: string,
  updates: {
    productName: string;
    brand: string;
    category: string;
    unit: string;
    imageUrl: string;
    quantityOnHand: number;
    minimumStock: number;
    purchasePrice: number;
    sellingPrice: number;
  },
  movementTypeOverride?: MovementType
): Promise<void> {
  const productName = sanitizeString(updates.productName, LIMITS.NAME_MAX);
  const brand = sanitizeString(updates.brand || '', LIMITS.BRAND_MAX);
  const category = sanitizeString(updates.category || 'General', LIMITS.CATEGORY_MAX);
  const unit = sanitizeString(updates.unit, LIMITS.UNIT_MAX);
  const imageUrl = sanitizeString(updates.imageUrl || '', LIMITS.IMAGE_URL_MAX);

  if (!productName || !unit) {
    throw new Error('Product name and unit are required.');
  }
  if (!isValidImageUrl(imageUrl)) {
    throw new Error('Please enter a valid http/https image URL or choose a preset image.');
  }
  if (updates.quantityOnHand < 0 || !Number.isFinite(updates.quantityOnHand)) {
    throw new Error('Stock quantity cannot be negative.');
  }

  let updatedRecord: InventoryRecord | null = null;
  let hasWholesalerListing = false;
  let hasDistributorListing = false;

  if (business.businessType === 'wholesaler') {
    try {
      const myListingsSnap = await getDocs(
        query(collection(db, 'wholesalerListings'), where('ownerId', '==', business.ownerId))
      );
      hasWholesalerListing = myListingsSnap.docs.some((d) => d.data().warehouseInventoryId === inventoryId);
    } catch {
      hasWholesalerListing = false;
    }
  } else if (business.businessType === 'distributor') {
    try {
      const myListingsSnap = await getDocs(
        query(collection(db, 'distributorListings'), where('ownerId', '==', business.ownerId))
      );
      hasDistributorListing = myListingsSnap.docs.some(
        (d) => d.data().distributorInventoryId === inventoryId
      );
    } catch {
      hasDistributorListing = false;
    }
  }

  const minStock = Math.max(0, updates.minimumStock || 0);

  try {
    await runTransaction(db, async (tx) => {
      const invRef = doc(db, 'inventory', inventoryId);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) {
        throw new Error('Inventory record not found.');
      }
      const existing = invSnap.data() as InventoryRecord;
      if (existing.ownerId !== business.ownerId) {
        throw new Error('You do not have permission to edit this inventory record.');
      }
      if (updates.quantityOnHand < existing.reservedQuantity) {
        throw new Error(
          `Physical stock (${updates.quantityOnHand}) cannot be lower than currently reserved stock (${existing.reservedQuantity}).`
        );
      }

      const whListingRef = doc(db, 'wholesalerListings', `${business.businessId}__${existing.productId}`);
      const whListingSnap =
        business.businessType === 'wholesaler' && hasWholesalerListing
          ? await tx.get(whListingRef)
          : null;

      const distListingRef = doc(db, 'distributorListings', `${business.businessId}__${existing.productId}`);
      const distListingSnap =
        business.businessType === 'distributor' && hasDistributorListing
          ? await tx.get(distListingRef)
          : null;

      tx.update(invRef, {
        productName,
        brand,
        category,
        unit,
        imageUrl,
        quantityOnHand: updates.quantityOnHand,
        minimumStock: minStock,
        purchasePrice: Math.max(0, updates.purchasePrice || 0),
        sellingPrice: Math.max(0, updates.sellingPrice || 0),
        updatedAt: serverTimestamp(),
      });

      const delta = updates.quantityOnHand - existing.quantityOnHand;
      if (delta !== 0) {
        const movementId = makeUniqueId('mov');
        const resolvedMovementType: MovementType =
          movementTypeOverride ||
          (business.businessType === 'retailer' && delta < 0 ? 'retail_sale' : 'manual_adjustment');
        tx.set(doc(db, 'stockMovements', movementId), {
          movementId,
          businessId: business.businessId,
          ownerId: business.ownerId,
          productId: existing.productId,
          productName,
          unit,
          movementType: resolvedMovementType,
          quantityChange: delta,
          referenceId: inventoryId,
          createdAt: serverTimestamp(),
        });
      }

      if (whListingSnap && whListingSnap.exists()) {
        const newWarehouseAvailable = updates.quantityOnHand - existing.reservedQuantity;
        tx.update(whListingRef, {
          warehouseAvailableQuantity: newWarehouseAvailable,
          productName,
          brand,
          category,
          imageUrl,
          unit,
          updatedAt: serverTimestamp(),
        });
      }

      if (distListingSnap && distListingSnap.exists()) {
        const distListing = distListingSnap.data() as DistributorListing;
        const newDistAvailable = updates.quantityOnHand - existing.reservedQuantity;
        tx.update(distListingRef, {
          availableQuantity: newDistAvailable,
          distributorPrice: updates.sellingPrice > 0 ? updates.sellingPrice : distListing.distributorPrice,
          productName,
          brand,
          category,
          imageUrl,
          unit,
          updatedAt: serverTimestamp(),
        });
      }

      updatedRecord = {
        ...existing,
        productName,
        quantityOnHand: updates.quantityOnHand,
        minimumStock: minStock,
        unit,
      };
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('cannot be') || error.message.includes('not found'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `inventory/${inventoryId}`);
  }

  if (updatedRecord) {
    const rec = updatedRecord as InventoryRecord;
    const shouldAlert =
      (business.businessType === 'retailer' && rec.quantityOnHand <= rec.minimumStock) ||
      (business.businessType === 'wholesaler' &&
        rec.quantityOnHand <= rec.minimumStock &&
        (rec.minimumStock > 0 || rec.quantityOnHand <= 0));
    if (shouldAlert) {
      await createDeduplicatedLowStockNotification({
        userId: business.ownerId,
        role: business.businessType,
        productId: rec.productId,
        productName: rec.productName,
        quantityOnHand: rec.quantityOnHand,
        minimumStock: rec.minimumStock,
        unit: rec.unit,
      });
    }
  }
}

export async function recordRetailSaleOrAdjustment(
  business: BusinessProfile,
  record: InventoryRecord,
  delta: number,
  movementType: MovementType
): Promise<void> {
  const newQty = record.quantityOnHand + delta;
  if (newQty < 0) {
    throw new Error('Cannot reduce stock below zero.');
  }
  await updateInventoryProduct(
    business,
    record.inventoryId,
    {
      productName: record.productName,
      brand: record.brand,
      category: record.category,
      unit: record.unit,
      imageUrl: record.imageUrl,
      quantityOnHand: newQty,
      minimumStock: record.minimumStock,
      purchasePrice: record.purchasePrice,
      sellingPrice: record.sellingPrice,
    },
    movementType
  );
}

export async function deleteRetailerInventoryProduct(inventoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'inventory', inventoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `inventory/${inventoryId}`);
  }
}
