import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PackageCheck,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { OrderStatus, PurchaseOrderStatus } from '../../types/vyapar';

export function getOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'Ready for Collection':
      return 'Ready for Pickup';
    case 'Collected':
      return 'Completed';
    default:
      return status;
  }
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  switch (status) {
    case 'Pending':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
          Pending
        </span>
      );
    case 'Accepted':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-800 whitespace-nowrap">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-600 shrink-0" />
          Accepted
        </span>
      );
    case 'Partially Accepted':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800 whitespace-nowrap">
          <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
          Partially Accepted
        </span>
      );
    case 'Ready for Collection':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 whitespace-nowrap">
          <PackageCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          Ready for Pickup
        </span>
      );
    case 'Collected':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 text-white shrink-0" />
          Completed
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
          Rejected
        </span>
      );
    case 'Cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          Cancelled
        </span>
      );
    case 'Expired':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-800 whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 text-orange-600 shrink-0" />
          Expired
        </span>
      );
  }
}

export function PurchaseOrderStatusBadge({ status }: { status: PurchaseOrderStatus }) {
  switch (status) {
    case 'Pending':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
          Pending
        </span>
      );
    case 'Accepted':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-800 whitespace-nowrap">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-600 shrink-0" />
          Accepted
        </span>
      );
    case 'Dispatched':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800 whitespace-nowrap">
          <Truck className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
          Dispatched
        </span>
      );
    case 'Received':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 text-white shrink-0" />
          Received
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
          Rejected
        </span>
      );
    case 'Cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 text-slate-500 shrink-0" />
          Cancelled
        </span>
      );
  }
}

export function StockLevelBadge({
  quantity,
  minimumStock,
}: {
  quantity: number;
  minimumStock: number;
}) {
  if (quantity <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
        Out of Stock
      </span>
    );
  }
  if (quantity <= minimumStock) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
        Low Stock
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 whitespace-nowrap">
      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
      In Stock
    </span>
  );
}
