import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { makeProductId, makeUniqueId } from '../lib/validation';
import {
  BusinessProfile,
  DistributorListing,
  InventoryRecord,
  WholesalerListing,
} from '../types/vyapar';
import {
  acceptPurchaseOrder,
  createPurchaseOrder,
  dispatchPurchaseOrder,
} from './distributorService';
import {
  acceptOrder,
  confirmOrderCollection,
  markOrderReadyForCollection,
  placeSelfPickupOrder,
} from './orderService';

interface SampleProductDef {
  name: string;
  brand: string;
  category: string;
  unit: string;
  imageUrl: string;
  retailQty: number;
  retailMin: number;
  purchasePrice: number;
  sellingPrice: number;
  warehouseQty: number;
  warehouseMin: number;
  distributorQty: number;
  distributorCost: number;
  distributorPrice: number;
}

const SAMPLE_PRODUCTS: SampleProductDef[] = [
  {
    name: 'Cooking Oil',
    brand: 'Golden Harvest',
    category: 'Cooking Oils & Fats',
    unit: 'cartons',
    imageUrl: '/src/assets/images/product_cooking_oil_1795589643732.jpg',
    retailQty: 4,
    retailMin: 5,
    purchasePrice: 4900,
    sellingPrice: 5450,
    warehouseQty: 100,
    warehouseMin: 15,
    distributorQty: 400,
    distributorCost: 4050,
    distributorPrice: 4320,
  },
  {
    name: 'Basmati Rice 25kg',
    brand: 'Harvest Fields',
    category: 'Grains & Flours',
    unit: 'bags',
    imageUrl: '/src/assets/images/product_grains_rice_1795589644479.jpg',
    retailQty: 0,
    retailMin: 4,
    purchasePrice: 4150,
    sellingPrice: 4650,
    warehouseQty: 80,
    warehouseMin: 15,
    distributorQty: 320,
    distributorCost: 3400,
    distributorPrice: 3650,
  },
  {
    name: 'Refined Sugar',
    brand: 'Aurora',
    category: 'Sugar & Sweeteners',
    unit: 'bags',
    imageUrl: '/src/assets/images/product_pantry_goods_1795589646030.jpg',
    retailQty: 22,
    retailMin: 8,
    purchasePrice: 2750,
    sellingPrice: 3150,
    warehouseQty: 120,
    warehouseMin: 20,
    distributorQty: 450,
    distributorCost: 2240,
    distributorPrice: 2420,
  },
  {
    name: 'Mineral Water Case',
    brand: 'PureSpring',
    category: 'Beverages',
    unit: 'packs',
    imageUrl: '/src/assets/images/product_beverages_pack_1795589644803.jpg',
    retailQty: 15,
    retailMin: 6,
    purchasePrice: 920,
    sellingPrice: 1200,
    warehouseQty: 90,
    warehouseMin: 15,
    distributorQty: 500,
    distributorCost: 740,
    distributorPrice: 810,
  },
  {
    name: 'Assorted Pantry Spices',
    brand: 'Daily Spice',
    category: 'Spices & Condiments',
    unit: 'cartons',
    imageUrl: '/src/assets/images/product_pantry_goods_1795589646030.jpg',
    retailQty: 3,
    retailMin: 5,
    purchasePrice: 3350,
    sellingPrice: 3900,
    warehouseQty: 12,
    warehouseMin: 15,
    distributorQty: 260,
    distributorCost: 2720,
    distributorPrice: 2950,
  },
];

async function getOwnedExistingIds(uid: string): Promise<{
  businessIds: Set<string>;
  inventoryIds: Set<string>;
  listingIds: Set<string>;
  distributorListingIds: Set<string>;
}> {
  const [bizSnap, invSnap, listSnap, distListSnap] = await Promise.all([
    getDocs(query(collection(db, 'businesses'), where('ownerId', '==', uid))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'businesses')
    ),
    getDocs(query(collection(db, 'inventory'), where('ownerId', '==', uid))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'inventory')
    ),
    getDocs(query(collection(db, 'wholesalerListings'), where('ownerId', '==', uid))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'wholesalerListings')
    ),
    getDocs(query(collection(db, 'distributorListings'), where('ownerId', '==', uid))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'distributorListings')
    ),
  ]);

  return {
    businessIds: new Set(bizSnap.docs.map((d) => d.id)),
    inventoryIds: new Set(invSnap.docs.map((d) => d.id)),
    listingIds: new Set(listSnap.docs.map((d) => d.id)),
    distributorListingIds: new Set(distListSnap.docs.map((d) => d.id)),
  };
}

async function ensureProductsExist(
  uid: string
): Promise<Map<string, { productId: string; def: SampleProductDef }>> {
  const result = new Map<string, { productId: string; def: SampleProductDef }>();

  const existingProductsSnap = await getDocs(
    query(collection(db, 'products'), where('isActive', '==', true))
  ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'products'));
  const existingProductIds = new Set(existingProductsSnap.docs.map((d) => d.id));

  const batch = writeBatch(db);
  let hasWrites = false;

  for (const def of SAMPLE_PRODUCTS) {
    const productId = makeProductId(def.name, def.brand, def.unit);
    result.set(def.name, { productId, def });
    if (!existingProductIds.has(productId)) {
      batch.set(doc(db, 'products', productId), {
        productId,
        name: def.name,
        nameLower: def.name.toLowerCase(),
        brand: def.brand,
        brandLower: def.brand.toLowerCase(),
        category: def.category,
        unit: def.unit,
        unitLower: def.unit.toLowerCase(),
        imageUrl: def.imageUrl,
        isActive: true,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
      hasWrites = true;
    }
  }

  if (hasWrites) {
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products');
    }
  }

  return result;
}

export async function seedRetailerSampleData(retailer: BusinessProfile): Promise<void> {
  const uid = retailer.ownerId;
  const [productMap, existing] = await Promise.all([
    ensureProductsExist(uid),
    getOwnedExistingIds(uid),
  ]);

  const demoWholesalers = [
    {
      businessId: `biz_demo_wh1_${uid.slice(0, 16)}`,
      businessName: 'Al-Noor Wholesale Depot',
      city: retailer.city || 'Lahore',
      address: 'Plot 14, Badami Bagh Market',
      phone: '+92 300 4100200',
    },
    {
      businessId: `biz_demo_wh2_${uid.slice(0, 16)}`,
      businessName: 'Crescent Traders Wholesale',
      city: 'Karachi',
      address: 'Warehouse 8, SITE Industrial Area',
      phone: '+92 321 5500800',
    },
    {
      businessId: `biz_demo_wh3_${uid.slice(0, 16)}`,
      businessName: 'Prime Bulk Supply',
      city: 'Islamabad',
      address: 'Sector I-10/3 Wholesale Hub',
      phone: '+92 333 7200900',
    },
  ];

  const batch1 = writeBatch(db);
  let batch1Writes = 0;

  for (const wh of demoWholesalers) {
    if (!existing.businessIds.has(wh.businessId)) {
      batch1.set(doc(db, 'businesses', wh.businessId), {
        businessId: wh.businessId,
        ownerId: uid,
        businessName: wh.businessName,
        businessType: 'wholesaler',
        city: wh.city,
        address: wh.address,
        phone: wh.phone,
        isVerified: true,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch1Writes++;
    }
  }

  for (const [, { productId, def }] of productMap.entries()) {
    const invId = `${retailer.businessId}__${productId}`;
    if (!existing.inventoryIds.has(invId)) {
      batch1.set(doc(db, 'inventory', invId), {
        inventoryId: invId,
        businessId: retailer.businessId,
        ownerId: uid,
        businessType: 'retailer',
        productId,
        productName: def.name,
        brand: def.brand,
        category: def.category,
        imageUrl: def.imageUrl,
        quantityOnHand: def.retailQty,
        reservedQuantity: 0,
        unit: def.unit,
        minimumStock: def.retailMin,
        purchasePrice: def.purchasePrice,
        sellingPrice: def.sellingPrice,
        updatedAt: serverTimestamp(),
      });
      batch1Writes++;

      if (def.retailQty > 0) {
        const movId = makeUniqueId('mov');
        batch1.set(doc(db, 'stockMovements', movId), {
          movementId: movId,
          businessId: retailer.businessId,
          ownerId: uid,
          productId,
          productName: def.name,
          unit: def.unit,
          movementType: 'initial_stock',
          quantityChange: def.retailQty,
          referenceId: invId,
          createdAt: serverTimestamp(),
        });
        batch1Writes++;
      }

      if (def.retailQty <= def.retailMin) {
        const notifId = makeUniqueId('notif');
        batch1.set(doc(db, 'notifications', notifId), {
          notificationId: notifId,
          userId: uid,
          title:
            def.retailQty <= 0
              ? `Out of stock: ${def.name}`
              : `Low stock alert: ${def.name}`,
          message:
            def.retailQty <= 0
              ? `${def.name} is out of stock (0 ${def.unit}). Search wholesalers to restock.`
              : `${def.name} is at ${def.retailQty} ${def.unit} (minimum: ${def.retailMin} ${def.unit}).`,
          type: 'low_stock',
          referenceId: productId,
          isRead: false,
          createdAt: serverTimestamp(),
        });
        batch1Writes++;
      }
    }
  }

  if (batch1Writes > 0) {
    try {
      await batch1.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'businesses');
    }
  }

  const whInventoryToCreate: Array<{
    wh: (typeof demoWholesalers)[number];
    productId: string;
    def: SampleProductDef;
    price: number;
    limit: number;
    moq: number;
  }> = [
    { wh: demoWholesalers[0], ...productMap.get('Cooking Oil')!, price: 5000, limit: 50, moq: 5 },
    { wh: demoWholesalers[1], ...productMap.get('Cooking Oil')!, price: 4900, limit: 40, moq: 5 },
    { wh: demoWholesalers[2], ...productMap.get('Cooking Oil')!, price: 5100, limit: 35, moq: 3 },
    { wh: demoWholesalers[0], ...productMap.get('Basmati Rice 25kg')!, price: 4150, limit: 45, moq: 5 },
    { wh: demoWholesalers[1], ...productMap.get('Basmati Rice 25kg')!, price: 4200, limit: 35, moq: 4 },
    { wh: demoWholesalers[2], ...productMap.get('Basmati Rice 25kg')!, price: 4250, limit: 40, moq: 5 },
    { wh: demoWholesalers[0], ...productMap.get('Refined Sugar')!, price: 2820, limit: 50, moq: 5 },
    { wh: demoWholesalers[1], ...productMap.get('Refined Sugar')!, price: 2750, limit: 60, moq: 5 },
    { wh: demoWholesalers[0], ...productMap.get('Mineral Water Case')!, price: 920, limit: 60, moq: 10 },
    { wh: demoWholesalers[2], ...productMap.get('Mineral Water Case')!, price: 950, limit: 50, moq: 8 },
    { wh: demoWholesalers[1], ...productMap.get('Assorted Pantry Spices')!, price: 3350, limit: 30, moq: 3 },
    { wh: demoWholesalers[2], ...productMap.get('Assorted Pantry Spices')!, price: 3420, limit: 25, moq: 3 },
  ];

  const batch2 = writeBatch(db);
  let batch2Writes = 0;

  for (const entry of whInventoryToCreate) {
    const invId = `${entry.wh.businessId}__${entry.productId}`;
    if (!existing.inventoryIds.has(invId)) {
      batch2.set(doc(db, 'inventory', invId), {
        inventoryId: invId,
        businessId: entry.wh.businessId,
        ownerId: uid,
        businessType: 'wholesaler',
        productId: entry.productId,
        productName: entry.def.name,
        brand: entry.def.brand,
        category: entry.def.category,
        imageUrl: entry.def.imageUrl,
        quantityOnHand: 90,
        reservedQuantity: 0,
        unit: entry.def.unit,
        minimumStock: entry.def.warehouseMin,
        purchasePrice: Math.round(entry.price * 0.88),
        sellingPrice: entry.price,
        updatedAt: serverTimestamp(),
      });
      batch2Writes++;
    }
  }

  if (batch2Writes > 0) {
    try {
      await batch2.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'inventory');
    }
  }

  const batch3 = writeBatch(db);
  let batch3Writes = 0;
  let sampleOilListing: WholesalerListing | null = null;
  let sampleSpicesListing: WholesalerListing | null = null;
  let sampleSugarListing: WholesalerListing | null = null;

  for (const entry of whInventoryToCreate) {
    const listingId = `${entry.wh.businessId}__${entry.productId}`;
    const warehouseInventoryId = `${entry.wh.businessId}__${entry.productId}`;
    if (!existing.listingIds.has(listingId)) {
      const listingPayload = {
        listingId,
        wholesalerId: entry.wh.businessId,
        ownerId: uid,
        wholesalerName: entry.wh.businessName,
        wholesalerCity: entry.wh.city,
        wholesalerAddress: entry.wh.address,
        wholesalerPhone: entry.wh.phone,
        productId: entry.productId,
        productName: entry.def.name,
        brand: entry.def.brand,
        category: entry.def.category,
        imageUrl: entry.def.imageUrl,
        unit: entry.def.unit,
        warehouseInventoryId,
        wholesalePrice: entry.price,
        minimumOrderQuantity: entry.moq,
        listingQuantityLimit: entry.limit,
        reservedQuantity: 0,
        warehouseAvailableQuantity: 90,
        isPublished: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch3.set(doc(db, 'wholesalerListings', listingId), listingPayload);
      batch3Writes++;

      if (entry.def.name === 'Cooking Oil' && entry.wh.businessId === demoWholesalers[1].businessId) {
        sampleOilListing = { ...listingPayload, createdAt: null, updatedAt: null };
      }
      if (
        entry.def.name === 'Assorted Pantry Spices' &&
        entry.wh.businessId === demoWholesalers[2].businessId
      ) {
        sampleSpicesListing = { ...listingPayload, createdAt: null, updatedAt: null };
      }
      if (entry.def.name === 'Refined Sugar' && entry.wh.businessId === demoWholesalers[1].businessId) {
        sampleSugarListing = { ...listingPayload, createdAt: null, updatedAt: null };
      }
    }
  }

  if (batch3Writes > 0) {
    try {
      await batch3.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'wholesalerListings');
    }
  }

  if (sampleOilListing) {
    await placeSelfPickupOrder({
      retailer,
      listing: sampleOilListing,
      quantity: 10,
    });
  }

  if (sampleSpicesListing) {
    const spicesOrderId = await placeSelfPickupOrder({
      retailer,
      listing: sampleSpicesListing,
      quantity: 5,
    });
    await acceptOrder(spicesOrderId);
    await markOrderReadyForCollection(spicesOrderId);
  }

  if (sampleSugarListing) {
    const sugarOrderId = await placeSelfPickupOrder({
      retailer,
      listing: sampleSugarListing,
      quantity: 5,
    });
    await acceptOrder(sugarOrderId);
    await markOrderReadyForCollection(sugarOrderId);
    await confirmOrderCollection(sugarOrderId);
  }
}

export async function seedWholesalerSampleData(wholesaler: BusinessProfile): Promise<void> {
  const uid = wholesaler.ownerId;
  const [productMap, existing] = await Promise.all([
    ensureProductsExist(uid),
    getOwnedExistingIds(uid),
  ]);

  const demoRetailer1: BusinessProfile = {
    businessId: `biz_demo_ret1_${uid.slice(0, 16)}`,
    ownerId: uid,
    businessName: 'City Mart Grocery',
    businessType: 'retailer',
    city: wholesaler.city || 'Lahore',
    address: 'Shop 22, Main Boulevard',
    phone: '+92 301 8800100',
    isVerified: true,
    isActive: true,
    createdAt: null,
    updatedAt: null,
  };

  const demoRetailer2: BusinessProfile = {
    businessId: `biz_demo_ret2_${uid.slice(0, 16)}`,
    ownerId: uid,
    businessName: 'Corner Fresh Store',
    businessType: 'retailer',
    city: wholesaler.city || 'Lahore',
    address: 'Block C Commercial Market',
    phone: '+92 345 9900300',
    isVerified: true,
    isActive: true,
    createdAt: null,
    updatedAt: null,
  };

  const demoDistributors = [
    {
      businessId: `biz_demo_dist1_${uid.slice(0, 16)}`,
      businessName: 'Indus National Distributors',
      city: wholesaler.city || 'Lahore',
      address: 'Plot 45, Sundar Industrial Estate',
      phone: '+92 300 7100500',
    },
    {
      businessId: `biz_demo_dist2_${uid.slice(0, 16)}`,
      businessName: 'Mehran Bulk Supply Co.',
      city: 'Karachi',
      address: 'Godown 12, Korangi Industrial Area',
      phone: '+92 322 6100900',
    },
  ];

  // Batch 1: Demo retailers + demo distributors + wholesaler's warehouse inventory
  const batch1 = writeBatch(db);
  let batch1Writes = 0;

  for (const ret of [demoRetailer1, demoRetailer2]) {
    if (!existing.businessIds.has(ret.businessId)) {
      batch1.set(doc(db, 'businesses', ret.businessId), {
        businessId: ret.businessId,
        ownerId: uid,
        businessName: ret.businessName,
        businessType: 'retailer',
        city: ret.city,
        address: ret.address,
        phone: ret.phone,
        isVerified: true,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch1Writes++;
    }
  }

  for (const dist of demoDistributors) {
    if (!existing.businessIds.has(dist.businessId)) {
      batch1.set(doc(db, 'businesses', dist.businessId), {
        businessId: dist.businessId,
        ownerId: uid,
        businessName: dist.businessName,
        businessType: 'distributor',
        city: dist.city,
        address: dist.address,
        phone: dist.phone,
        isVerified: true,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch1Writes++;
    }
  }

  for (const [, { productId, def }] of productMap.entries()) {
    const invId = `${wholesaler.businessId}__${productId}`;
    if (!existing.inventoryIds.has(invId)) {
      batch1.set(doc(db, 'inventory', invId), {
        inventoryId: invId,
        businessId: wholesaler.businessId,
        ownerId: uid,
        businessType: 'wholesaler',
        productId,
        productName: def.name,
        brand: def.brand,
        category: def.category,
        imageUrl: def.imageUrl,
        quantityOnHand: def.warehouseQty,
        reservedQuantity: 0,
        unit: def.unit,
        minimumStock: def.warehouseMin,
        purchasePrice: def.distributorPrice,
        sellingPrice: def.purchasePrice,
        updatedAt: serverTimestamp(),
      });
      batch1Writes++;

      const movId = makeUniqueId('mov');
      batch1.set(doc(db, 'stockMovements', movId), {
        movementId: movId,
        businessId: wholesaler.businessId,
        ownerId: uid,
        productId,
        productName: def.name,
        unit: def.unit,
        movementType: 'initial_stock',
        quantityChange: def.warehouseQty,
        referenceId: invId,
        createdAt: serverTimestamp(),
      });
      batch1Writes++;

      if (def.warehouseQty <= def.warehouseMin) {
        const notifId = makeUniqueId('notif');
        batch1.set(doc(db, 'notifications', notifId), {
          notificationId: notifId,
          userId: uid,
          title: `Low stock alert: ${def.name}`,
          message: `${def.name} is at ${def.warehouseQty} ${def.unit} (minimum: ${def.warehouseMin} ${def.unit}). Browse distributors to create a purchase order.`,
          type: 'low_stock',
          referenceId: productId,
          isRead: false,
          createdAt: serverTimestamp(),
        });
        batch1Writes++;
      }
    }
  }

  if (batch1Writes > 0) {
    try {
      await batch1.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'inventory');
    }
  }

  // Batch 2: Publish wholesaler listings + distributor inventories
  const batch2 = writeBatch(db);
  let batch2Writes = 0;
  const createdListings = new Map<string, WholesalerListing>();
  const distInvEntries: Array<{
    dist: (typeof demoDistributors)[number];
    productId: string;
    def: SampleProductDef;
    price: number;
    moq: number;
  }> = [];

  for (const [, { productId, def }] of productMap.entries()) {
    const listingId = `${wholesaler.businessId}__${productId}`;
    const warehouseInventoryId = `${wholesaler.businessId}__${productId}`;
    if (!existing.listingIds.has(listingId)) {
      const payload = {
        listingId,
        wholesalerId: wholesaler.businessId,
        ownerId: uid,
        wholesalerName: wholesaler.businessName,
        wholesalerCity: wholesaler.city,
        wholesalerAddress: wholesaler.address,
        wholesalerPhone: wholesaler.phone,
        productId,
        productName: def.name,
        brand: def.brand,
        category: def.category,
        imageUrl: def.imageUrl,
        unit: def.unit,
        warehouseInventoryId,
        wholesalePrice: def.purchasePrice,
        minimumOrderQuantity: 5,
        listingQuantityLimit: Math.min(50, def.warehouseQty),
        reservedQuantity: 0,
        warehouseAvailableQuantity: def.warehouseQty,
        isPublished: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch2.set(doc(db, 'wholesalerListings', listingId), payload);
      batch2Writes++;
      createdListings.set(def.name, { ...payload, createdAt: null, updatedAt: null });
    }

    // Seed distributor inventory for both demo distributors
    demoDistributors.forEach((dist, idx) => {
      const price = idx === 0 ? def.distributorPrice : Math.round(def.distributorPrice * 1.03);
      distInvEntries.push({
        dist,
        productId,
        def,
        price,
        moq: 10,
      });
      const distInvId = `${dist.businessId}__${productId}`;
      if (!existing.inventoryIds.has(distInvId)) {
        batch2.set(doc(db, 'inventory', distInvId), {
          inventoryId: distInvId,
          businessId: dist.businessId,
          ownerId: uid,
          businessType: 'distributor',
          productId,
          productName: def.name,
          brand: def.brand,
          category: def.category,
          imageUrl: def.imageUrl,
          quantityOnHand: def.distributorQty,
          reservedQuantity: 0,
          unit: def.unit,
          minimumStock: 30,
          purchasePrice: def.distributorCost,
          sellingPrice: price,
          updatedAt: serverTimestamp(),
        });
        batch2Writes++;
      }
    });
  }

  if (batch2Writes > 0) {
    try {
      await batch2.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'wholesalerListings');
    }
  }

  // Batch 3: Publish demo distributor listings (inventory committed in Batch 2)
  const batch3 = writeBatch(db);
  let batch3Writes = 0;
  let sampleSpicesDistListing: DistributorListing | null = null;
  let sampleOilDistListing: DistributorListing | null = null;

  for (const entry of distInvEntries) {
    const listingId = `${entry.dist.businessId}__${entry.productId}`;
    const distInvId = `${entry.dist.businessId}__${entry.productId}`;
    if (!existing.distributorListingIds.has(listingId)) {
      const payload = {
        listingId,
        distributorId: entry.dist.businessId,
        ownerId: uid,
        distributorName: entry.dist.businessName,
        distributorCity: entry.dist.city,
        distributorAddress: entry.dist.address,
        distributorPhone: entry.dist.phone,
        productId: entry.productId,
        productName: entry.def.name,
        brand: entry.def.brand,
        category: entry.def.category,
        imageUrl: entry.def.imageUrl,
        unit: entry.def.unit,
        distributorInventoryId: distInvId,
        distributorPrice: entry.price,
        minimumOrderQuantity: entry.moq,
        availableQuantity: entry.def.distributorQty,
        reservedQuantity: 0,
        isPublished: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch3.set(doc(db, 'distributorListings', listingId), payload);
      batch3Writes++;

      if (
        entry.def.name === 'Assorted Pantry Spices' &&
        entry.dist.businessId === demoDistributors[0].businessId
      ) {
        sampleSpicesDistListing = { ...payload, createdAt: null, updatedAt: null };
      }
      if (
        entry.def.name === 'Cooking Oil' &&
        entry.dist.businessId === demoDistributors[1].businessId
      ) {
        sampleOilDistListing = { ...payload, createdAt: null, updatedAt: null };
      }
    }
  }

  if (batch3Writes > 0) {
    try {
      await batch3.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'distributorListings');
    }
  }

  // Step 4: Seed 3 incoming retailer orders (Pending, Accepted, Ready for Pickup)
  const oilListing = createdListings.get('Cooking Oil');
  if (oilListing) {
    await placeSelfPickupOrder({
      retailer: demoRetailer1,
      listing: oilListing,
      quantity: 10,
    });
  }

  const riceListing = createdListings.get('Basmati Rice 25kg');
  if (riceListing) {
    const riceOrderId = await placeSelfPickupOrder({
      retailer: demoRetailer2,
      listing: riceListing,
      quantity: 8,
    });
    await acceptOrder(riceOrderId);
  }

  const sugarListing = createdListings.get('Refined Sugar');
  if (sugarListing) {
    const retSugarInvId = `${demoRetailer1.businessId}__${sugarListing.productId}`;
    if (!existing.inventoryIds.has(retSugarInvId)) {
      const invBatch = writeBatch(db);
      invBatch.set(doc(db, 'inventory', retSugarInvId), {
        inventoryId: retSugarInvId,
        businessId: demoRetailer1.businessId,
        ownerId: uid,
        businessType: 'retailer',
        productId: sugarListing.productId,
        productName: sugarListing.productName,
        brand: sugarListing.brand,
        category: sugarListing.category,
        imageUrl: sugarListing.imageUrl,
        quantityOnHand: 4,
        reservedQuantity: 0,
        unit: sugarListing.unit,
        minimumStock: 5,
        purchasePrice: sugarListing.wholesalePrice,
        sellingPrice: 3150,
        updatedAt: serverTimestamp(),
      } as Omit<InventoryRecord, 'updatedAt'> & { updatedAt: ReturnType<typeof serverTimestamp> });
      try {
        await invBatch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `inventory/${retSugarInvId}`);
      }
    }

    const sugarOrderId = await placeSelfPickupOrder({
      retailer: demoRetailer1,
      listing: sugarListing,
      quantity: 10,
    });
    await acceptOrder(sugarOrderId);
    await markOrderReadyForCollection(sugarOrderId);
  }

  // Step 5: Seed 2 distributor purchase orders (1 Dispatched ready to confirm receipt, 1 Pending)
  if (sampleSpicesDistListing) {
    const spicesPoId = await createPurchaseOrder({
      wholesaler,
      listing: sampleSpicesDistListing,
      quantity: 30,
      notes: 'Replenish low-stock spices shelf.',
    });
    await acceptPurchaseOrder(spicesPoId);
    await dispatchPurchaseOrder(spicesPoId);
  }

  if (sampleOilDistListing) {
    await createPurchaseOrder({
      wholesaler,
      listing: sampleOilDistListing,
      quantity: 40,
      notes: 'Monthly bulk cooking oil replenishment.',
    });
  }
}

export async function seedDistributorSampleData(distributor: BusinessProfile): Promise<void> {
  const uid = distributor.ownerId;
  const [productMap, existing] = await Promise.all([
    ensureProductsExist(uid),
    getOwnedExistingIds(uid),
  ]);

  const demoWholesalers: BusinessProfile[] = [
    {
      businessId: `biz_demo_dwh1_${uid.slice(0, 16)}`,
      ownerId: uid,
      businessName: 'Al-Noor Wholesale Depot',
      businessType: 'wholesaler',
      city: distributor.city || 'Lahore',
      address: 'Plot 14, Badami Bagh Market',
      phone: '+92 300 4100200',
      isVerified: true,
      isActive: true,
      createdAt: null,
      updatedAt: null,
    },
    {
      businessId: `biz_demo_dwh2_${uid.slice(0, 16)}`,
      ownerId: uid,
      businessName: 'Lahore Bulk Traders',
      businessType: 'wholesaler',
      city: distributor.city || 'Lahore',
      address: 'Gate 3, Shah Alam Market',
      phone: '+92 321 9400100',
      isVerified: true,
      isActive: true,
      createdAt: null,
      updatedAt: null,
    },
  ];

  // Batch 1: Demo wholesaler businesses + distributor's own stock inventory
  const batch1 = writeBatch(db);
  let batch1Writes = 0;

  for (const wh of demoWholesalers) {
    if (!existing.businessIds.has(wh.businessId)) {
      batch1.set(doc(db, 'businesses', wh.businessId), {
        businessId: wh.businessId,
        ownerId: uid,
        businessName: wh.businessName,
        businessType: 'wholesaler',
        city: wh.city,
        address: wh.address,
        phone: wh.phone,
        isVerified: true,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch1Writes++;
    }
  }

  for (const [, { productId, def }] of productMap.entries()) {
    const invId = `${distributor.businessId}__${productId}`;
    if (!existing.inventoryIds.has(invId)) {
      batch1.set(doc(db, 'inventory', invId), {
        inventoryId: invId,
        businessId: distributor.businessId,
        ownerId: uid,
        businessType: 'distributor',
        productId,
        productName: def.name,
        brand: def.brand,
        category: def.category,
        imageUrl: def.imageUrl,
        quantityOnHand: def.distributorQty,
        reservedQuantity: 0,
        unit: def.unit,
        minimumStock: 30,
        purchasePrice: def.distributorCost,
        sellingPrice: def.distributorPrice,
        updatedAt: serverTimestamp(),
      });
      batch1Writes++;

      const movId = makeUniqueId('mov');
      batch1.set(doc(db, 'stockMovements', movId), {
        movementId: movId,
        businessId: distributor.businessId,
        ownerId: uid,
        productId,
        productName: def.name,
        unit: def.unit,
        movementType: 'initial_stock',
        quantityChange: def.distributorQty,
        referenceId: invId,
        createdAt: serverTimestamp(),
      });
      batch1Writes++;
    }
  }

  if (batch1Writes > 0) {
    try {
      await batch1.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'inventory');
    }
  }

  // Batch 2: Publish distributor catalogue listings
  const batch2 = writeBatch(db);
  let batch2Writes = 0;
  const createdListings = new Map<string, DistributorListing>();

  for (const [, { productId, def }] of productMap.entries()) {
    const listingId = `${distributor.businessId}__${productId}`;
    const distInvId = `${distributor.businessId}__${productId}`;
    if (!existing.distributorListingIds.has(listingId)) {
      const payload = {
        listingId,
        distributorId: distributor.businessId,
        ownerId: uid,
        distributorName: distributor.businessName,
        distributorCity: distributor.city,
        distributorAddress: distributor.address,
        distributorPhone: distributor.phone,
        productId,
        productName: def.name,
        brand: def.brand,
        category: def.category,
        imageUrl: def.imageUrl,
        unit: def.unit,
        distributorInventoryId: distInvId,
        distributorPrice: def.distributorPrice,
        minimumOrderQuantity: 10,
        availableQuantity: def.distributorQty,
        reservedQuantity: 0,
        isPublished: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch2.set(doc(db, 'distributorListings', listingId), payload);
      batch2Writes++;
      createdListings.set(def.name, { ...payload, createdAt: null, updatedAt: null });
    }
  }

  if (batch2Writes > 0) {
    try {
      await batch2.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'distributorListings');
    }
  }

  // Step 3: Seed 2 incoming Purchase Orders (Pending & Accepted)
  const oilDistListing = createdListings.get('Cooking Oil');
  if (oilDistListing) {
    await createPurchaseOrder({
      wholesaler: demoWholesalers[0],
      listing: oilDistListing,
      quantity: 50,
      notes: 'Urgent warehouse restock requested.',
    });
  }

  const riceDistListing = createdListings.get('Basmati Rice 25kg');
  if (riceDistListing) {
    const ricePoId = await createPurchaseOrder({
      wholesaler: demoWholesalers[1],
      listing: riceDistListing,
      quantity: 40,
      notes: 'Ready for dispatch truck #4.',
    });
    await acceptPurchaseOrder(ricePoId);
  }
}
