import { Timestamp } from 'firebase/firestore';

export type UserRole = 'retailer' | 'wholesaler' | 'distributor';

export type OrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Partially Accepted'
  | 'Rejected'
  | 'Ready for Collection'
  | 'Collected'
  | 'Cancelled'
  | 'Expired';

export type PurchaseOrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Rejected'
  | 'Dispatched'
  | 'Received'
  | 'Cancelled';

export type MovementType =
  | 'initial_stock'
  | 'manual_adjustment'
  | 'retail_sale'
  | 'wholesale_dispatch'
  | 'retail_restock'
  | 'wholesale_purchase'
  | 'distributor_dispatch';

export type NotificationType =
  | 'order_placed'
  | 'order_accepted'
  | 'order_partial'
  | 'order_rejected'
  | 'order_ready'
  | 'order_collected'
  | 'order_cancelled'
  | 'order_expired'
  | 'po_placed'
  | 'po_accepted'
  | 'po_rejected'
  | 'po_dispatched'
  | 'po_received'
  | 'low_stock';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  businessId: string;
  isActive: boolean;
  createdAt: Timestamp | null;
}

export interface BusinessProfile {
  businessId: string;
  ownerId: string;
  businessName: string;
  businessType: UserRole;
  city: string;
  address: string;
  phone: string;
  isVerified: boolean;
  isActive: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Product {
  productId: string;
  name: string;
  nameLower: string;
  brand: string;
  brandLower: string;
  category: string;
  unit: string;
  unitLower: string;
  imageUrl: string;
  isActive: boolean;
  createdBy: string;
  createdAt: Timestamp | null;
}

export interface InventoryRecord {
  inventoryId: string;
  businessId: string;
  ownerId: string;
  businessType: UserRole;
  productId: string;
  productName: string;
  brand: string;
  category: string;
  imageUrl: string;
  quantityOnHand: number;
  reservedQuantity: number;
  unit: string;
  minimumStock: number;
  purchasePrice: number;
  sellingPrice: number;
  lastOrderId?: string;
  lastPoId?: string;
  updatedAt: Timestamp | null;
}

export interface WholesalerListing {
  listingId: string;
  wholesalerId: string;
  ownerId: string;
  wholesalerName: string;
  wholesalerCity: string;
  wholesalerAddress: string;
  wholesalerPhone: string;
  productId: string;
  productName: string;
  brand: string;
  category: string;
  imageUrl: string;
  unit: string;
  warehouseInventoryId: string;
  wholesalePrice: number;
  minimumOrderQuantity: number;
  listingQuantityLimit: number;
  reservedQuantity: number;
  warehouseAvailableQuantity: number;
  isPublished: boolean;
  lastOrderId?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DistributorListing {
  listingId: string;
  distributorId: string;
  ownerId: string;
  distributorName: string;
  distributorCity: string;
  distributorAddress: string;
  distributorPhone: string;
  productId: string;
  productName: string;
  brand: string;
  category: string;
  imageUrl: string;
  unit: string;
  distributorInventoryId: string;
  distributorPrice: number;
  minimumOrderQuantity: number;
  availableQuantity: number;
  reservedQuantity: number;
  isPublished: boolean;
  lastPoId?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface OrderItem {
  productId: string;
  productName: string;
  brand: string;
  category: string;
  imageUrl: string;
  unit: string;
  quantity: number;
  requestedQuantity?: number;
  unitPrice: number;
  lineTotal: number;
  listingId: string;
  warehouseInventoryId: string;
}

export interface OrderRecord {
  orderId: string;
  retailerId: string;
  retailerOwnerId: string;
  retailerName: string;
  retailerCity: string;
  retailerPhone: string;
  wholesalerId: string;
  wholesalerOwnerId: string;
  wholesalerName: string;
  wholesalerCity: string;
  wholesalerAddress: string;
  wholesalerPhone: string;
  items: OrderItem[];
  totalAmount: number;
  fulfillmentMethod: 'self_pickup';
  status: OrderStatus;
  expiresAt?: Timestamp | null;
  unitCostAtSale?: number;
  costTotal?: number;
  grossProfit?: number;
  note?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  collectedAt: Timestamp | null;
}

export interface PurchaseOrderItem {
  productId: string;
  productName: string;
  brand: string;
  category: string;
  imageUrl: string;
  unit: string;
  quantity: number;
  receivedQuantity: number;
  unitPrice: number;
  lineTotal: number;
  listingId: string;
  distributorInventoryId: string;
}

export interface PurchaseOrderRecord {
  purchaseOrderId: string;
  wholesalerId: string;
  wholesalerOwnerId: string;
  wholesalerName: string;
  wholesalerCity: string;
  wholesalerPhone: string;
  distributorId: string;
  distributorOwnerId: string;
  distributorName: string;
  distributorCity: string;
  distributorAddress: string;
  distributorPhone: string;
  items: PurchaseOrderItem[];
  totalAmount: number;
  receivedTotalAmount: number;
  status: PurchaseOrderStatus;
  notes?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  dispatchedAt: Timestamp | null;
  receivedAt: Timestamp | null;
}

export interface StockMovement {
  movementId: string;
  businessId: string;
  ownerId: string;
  productId: string;
  productName: string;
  unit: string;
  movementType: MovementType;
  quantityChange: number;
  referenceId: string;
  createdAt: Timestamp | null;
}

export interface AppNotification {
  notificationId: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  referenceId: string;
  isRead: boolean;
  createdAt: Timestamp | null;
}

export const PRODUCT_CATEGORIES = [
  'Cooking Oils & Fats',
  'Grains & Flours',
  'Sugar & Sweeteners',
  'Beverages',
  'Spices & Condiments',
  'Dairy & Packaged Foods',
  'Personal & Home Care',
  'General',
] as const;

export const PRODUCT_UNITS = [
  'cartons',
  'bags',
  'kg',
  'liters',
  'packs',
  'boxes',
  'units',
] as const;

export const PRESET_PRODUCT_IMAGES = [
  {
    label: 'Cooking Oil & Bulk Bottles',
    url: '/src/assets/images/product_cooking_oil_1795589643732.jpg',
  },
  {
    label: 'Grains, Rice & Flour Sacks',
    url: '/src/assets/images/product_grains_rice_1795589644479.jpg',
  },
  {
    label: 'Beverage Cases & Bottles',
    url: '/src/assets/images/product_beverages_pack_1795589644803.jpg',
  },
  {
    label: 'Packaged Pantry Staples',
    url: '/src/assets/images/product_pantry_goods_1795589646030.jpg',
  },
] as const;
