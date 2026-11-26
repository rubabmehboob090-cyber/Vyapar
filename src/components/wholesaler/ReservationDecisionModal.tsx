import React, { useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { ProductImage } from '../common/ProductImage';
import { useToast } from '../../contexts/ToastContext';
import { extractFriendlyError, formatCurrency, formatQuantity } from '../../lib/validation';
import { acceptOrder, rejectOrder } from '../../services/orderService';
import { InventoryRecord, OrderRecord } from '../../types/vyapar';

interface ReservationDecisionModalProps {
  open: boolean;
  order: OrderRecord | null;
  mode: 'accept' | 'reject';
  warehouseItem?: InventoryRecord | null;
  onClose: () => void;
}

const EXPIRY_OPTIONS = [
  { label: '48 hours (Standard)', value: '48h', hours: 48 },
  { label: '24 hours', value: '24h', hours: 24 },
  { label: '72 hours', value: '72h', hours: 72 },
  { label: '1 minute (Demo Expiry Test)', value: '1m', minutes: 1 },
] as const;

export function ReservationDecisionModal({
  open,
  order,
  mode,
  warehouseItem,
  onClose,
}: ReservationDecisionModalProps) {
  const { showToast } = useToast();
  const [acceptedQty, setAcceptedQty] = useState('');
  const [expiryChoice, setExpiryChoice] = useState<string>('48h');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !order) return;
    const item = order.items[0];
    const requested = item.requestedQuantity ?? item.quantity;
    const availableWarehouse = warehouseItem
      ? Math.max(0, warehouseItem.quantityOnHand - warehouseItem.reservedQuantity)
      : requested;
    const defaultAccept = Math.max(1, Math.min(requested, availableWarehouse || requested));
    setAcceptedQty(String(defaultAccept));
    setExpiryChoice('48h');
    setNote('');
    setErrorMsg(null);
  }, [open, order, warehouseItem, mode]);

  if (!open || !order) return null;

  const item = order.items[0];
  const requestedQty = item.requestedQuantity ?? item.quantity;
  const availableWarehouse = warehouseItem
    ? Math.max(0, warehouseItem.quantityOnHand - warehouseItem.reservedQuantity)
    : null;
  const parsedQty = Number(acceptedQty) || 0;
  const isPartial = mode === 'accept' && parsedQty > 0 && parsedQty < requestedQty;
  const adjustedTotal = parsedQty * item.unitPrice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'accept') {
      if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
        setErrorMsg('Accepted quantity must be greater than zero.');
        return;
      }
      if (parsedQty > requestedQty) {
        setErrorMsg(`Accepted quantity cannot exceed requested quantity (${requestedQty}).`);
        return;
      }
      if (availableWarehouse !== null && parsedQty > availableWarehouse) {
        setErrorMsg(
          `Only ${availableWarehouse} ${item.unit} available in warehouse. Enter a partial quantity up to ${availableWarehouse} or reject.`
        );
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'accept') {
        const selectedExpiry = EXPIRY_OPTIONS.find((opt) => opt.value === expiryChoice);
        await acceptOrder(order.orderId, {
          acceptedQuantity: parsedQty,
          expiryHours: selectedExpiry && 'hours' in selectedExpiry ? selectedExpiry.hours : undefined,
          expiryMinutes:
            selectedExpiry && 'minutes' in selectedExpiry ? selectedExpiry.minutes : undefined,
          note: note.trim() || undefined,
        });
        showToast(
          isPartial ? 'Reservation partially accepted' : 'Reservation accepted & stock allocated',
          'success',
          `${parsedQty} of ${requestedQty} ${item.unit} allocated for ${order.retailerName}.`
        );
      } else {
        await rejectOrder(order.orderId, note.trim() || undefined);
        showToast('Reservation rejected', 'info', 'No warehouse inventory was allocated.');
      }
      onClose();
    } catch (err) {
      setErrorMsg(extractFriendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reservation-decision-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl my-8">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <ProductImage src={item.imageUrl} alt={item.productName} className="h-12 w-12" />
            <div>
              <h3 id="reservation-decision-title" className="text-base font-bold text-slate-900">
                {mode === 'accept' ? 'Accept or Partially Allocate Reservation' : 'Reject Reservation Request'}
              </h3>
              <p className="text-xs text-slate-500">
                #{order.orderId.slice(-8)} · {order.retailerName} ({order.retailerCity})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 border border-slate-100 text-xs">
            <div>
              <p className="text-slate-500">Requested Qty</p>
              <p className="font-bold font-mono tabular-nums text-slate-900">
                {formatQuantity(requestedQty)} {item.unit}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Warehouse Avail.</p>
              <p
                className={`font-bold font-mono tabular-nums ${
                  availableWarehouse !== null && availableWarehouse < requestedQty
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {availableWarehouse !== null
                  ? `${formatQuantity(availableWarehouse)} ${item.unit}`
                  : 'Checked on save'}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Unit Price</p>
              <p className="font-semibold font-mono tabular-nums text-slate-900">
                {formatCurrency(item.unitPrice)}
              </p>
            </div>
          </div>

          {mode === 'accept' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="reservation-accepted-qty"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Quantity to Allocate ({item.unit})
                  </label>
                  <input
                    id="reservation-accepted-qty"
                    name="acceptedQty"
                    type="number"
                    required
                    min={1}
                    max={requestedQty}
                    step={1}
                    value={acceptedQty}
                    onChange={(e) => setAcceptedQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-mono tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    {isPartial
                      ? `Partial acceptance (${parsedQty} of ${requestedQty} ${item.unit})`
                      : 'Full requested quantity'}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="reservation-expiry-window"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Reservation Expiry Window
                  </label>
                  <select
                    id="reservation-expiry-window"
                    name="expiryWindow"
                    value={expiryChoice}
                    onChange={(e) => setExpiryChoice(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                  >
                    {EXPIRY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="text-slate-600">Allocated Order Total</span>
                <span className="font-bold font-mono tabular-nums text-emerald-700 text-sm">
                  {formatCurrency(adjustedTotal)}
                </span>
              </div>
            </>
          )}

          <div>
            <label htmlFor="reservation-decision-note" className="block text-xs font-medium text-slate-700 mb-1">
              {mode === 'accept' ? 'Pickup Note / Partial Reason (Optional)' : 'Rejection Reason (Optional)'}
            </label>
            <textarea
              id="reservation-decision-note"
              name="note"
              rows={2}
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                mode === 'accept'
                  ? 'e.g., Loading bay #2 open 9am–6pm, or reason for partial quantity...'
                  : 'e.g., Current batch sold out; fresh stock arriving Friday...'
              }
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
                mode === 'accept'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : mode === 'accept' ? (
                <Check className="h-4 w-4" />
              ) : (
                <X className="h-4 w-4" />
              )}
              {mode === 'accept'
                ? isPartial
                  ? 'Partially Accept & Reserve'
                  : 'Accept Full & Reserve'
                : 'Reject Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
