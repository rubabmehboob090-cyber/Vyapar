# Vyapar Security Specification (Phase 0 / Phase 2)

## 1. Data Invariants
1. **User Isolation & Workspace Ownership**: A user profile (`users/{uid}`) is strictly readable and writable by `uid == request.auth.uid`. Switching `role`/`businessId` is permitted only to another active business whose `ownerId == request.auth.uid` and `businessType == role`.
2. **Business Ownership & Discovery**: A business (`businesses/{businessId}`) is owned by `ownerId == request.auth.uid`. Only `'wholesaler'` and `'distributor'` business profiles are discoverable; `'retailer'` profiles remain strictly private to their owner.
3. **Private Inventory Isolation**: Retailers, wholesalers, and distributors can only read their own `inventory/{inventoryId}` records (`resource.data.ownerId == request.auth.uid`). Retailers cannot read wholesaler or distributor inventory records.
4. **Non-Negative Stock & Allocations**: `quantityOnHand >= 0`, `reservedQuantity >= 0`, and `reservedQuantity <= quantityOnHand`. On listings, `reservedQuantity >= 0`.
5. **Reservation Lifecycle Integrity (`orders`)**:
   - Reservations start in `Pending` with `fulfillmentMethod == 'self_pickup'`, `quantity >= listing.minimumOrderQuantity`, `quantity <= min(listingRemaining, warehouseAvailable)`, and `unitPrice == listing.wholesalePrice`.
   - `Pending` -> `Accepted` (wholesaler only, reserves full `quantity` on warehouse & listing).
   - `Pending` -> `Partially Accepted` (wholesaler only, reserves `1 <= acceptedQty < requestedQty`, stores `requestedQuantity` and updates `quantity`/`lineTotal`/`totalAmount`).
   - `Pending` -> `Rejected` (wholesaler only, no stock changes).
   - `Pending` -> `Cancelled` (retailer only, no stock changes).
   - `Accepted` / `Partially Accepted` -> `Ready for Collection` (wholesaler only, no stock changes).
   - `Accepted` / `Partially Accepted` -> `Cancelled` (participant only, atomically releases `reservedQuantity`).
   - `Accepted` / `Partially Accepted` -> `Expired` (participant only when `request.time >= existing().expiresAt`, atomically releases `reservedQuantity`).
   - `Ready for Collection` -> `Collected` (wholesaler only, atomically deducts wholesaler `quantityOnHand` and `reservedQuantity`, deducts listing `reservedQuantity`, increments/creates retailer `quantityOnHand`, writes both `stockMovements`, captures `unitCostAtSale`/`costTotal`/`grossProfit`, sets `collectedAt == request.time`).
   - Terminal states (`Collected`, `Rejected`, `Cancelled`, `Expired`) cannot transition again.
6. **Purchase Order Integrity (`purchaseOrders`)**:
   - POs start in `Pending` with `unitPrice == distributorListing.distributorPrice` and `quantity <= distributorListing.availableQuantity`. Creating a PO never alters wholesaler inventory.
   - `Pending` -> `Accepted` (distributor only, reserves `distributorInventory.reservedQuantity` and `distributorListing.reservedQuantity`, reduces `distributorListing.availableQuantity`).
   - `Pending` -> `Rejected` (distributor only).
   - `Pending` -> `Cancelled` (wholesaler only).
   - `Accepted` -> `Cancelled` (participant only, releases distributor reservations).
   - `Accepted` -> `Dispatched` (distributor only, sets `dispatchedAt == request.time`, deducts distributor physical & reserved stock; never alters wholesaler inventory).
   - `Dispatched` -> `Received` (wholesaler only, sets `receivedAt == request.time`, validates `1 <= receivedQuantity <= orderedQuantity`, atomically increments/creates wholesaler `inventory` by `receivedQuantity` and logs `wholesale_purchase` `stockMovement`).
   - Terminal states (`Received`, `Rejected`, `Cancelled`) cannot transition again.
7. **Server Timestamps**: All `createdAt`, `updatedAt`, `collectedAt`, `dispatchedAt`, and `receivedAt` timestamps must match `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads
1. **Cross-Tenant Inventory Read**: Retailer attempts `get` or `list` on Wholesaler or Distributor `inventory/{inventoryId}` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Business**: User updates `businesses/{businessId}` adding `isVerified: true, extraAdmin: true` -> `PERMISSION_DENIED`.
3. **Price Tampering on Reservation Create**: Retailer creates `orders/{orderId}` with `items[0].unitPrice: 1` when `listing.wholesalePrice == 5000` -> `PERMISSION_DENIED`.
4. **Partial Accept Inflation**: Wholesaler updates `orders/{orderId}` to `Partially Accepted` with `items[0].quantity > existing().items[0].quantity` -> `PERMISSION_DENIED`.
5. **Premature Expiry**: Participant tries to mark `Accepted` order as `Expired` when `request.time < existing().expiresAt` -> `PERMISSION_DENIED`.
6. **Duplicate Collection Confirmation**: Wholesaler attempts to update `orders/{orderId}` from `Collected` to `Collected` -> `PERMISSION_DENIED`.
7. **PO Stock Injection Before Receipt**: Wholesaler increments their own `inventory` referencing a `Pending` or `Dispatched` `purchaseOrder` -> `PERMISSION_DENIED`.
8. **Distributor Self-Receiving PO**: Distributor updates `purchaseOrders/{poId}` from `Dispatched` to `Received` -> `PERMISSION_DENIED`.
9. **Over-Receipt on PO**: Wholesaler confirms `receivedQuantity: 50` when `orderedQuantity: 10` -> `PERMISSION_DENIED`.
10. **Negative Warehouse Stock**: Wholesaler sets `quantityOnHand: 5` when `reservedQuantity: 10` -> `PERMISSION_DENIED`.
11. **ID Poisoning**: Client submits a 500-character document ID containing `/` or spaces -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Client creates a PO or order with `createdAt: Timestamp(2020-01-01)` -> `PERMISSION_DENIED`.
