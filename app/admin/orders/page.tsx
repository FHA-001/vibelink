"use client";

import { useCallback, useEffect, useState } from "react";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/use-toast";
import { AdminShell } from "@/components/admin/admin-shell";
import { fetchAdminJson, sendAdminJson } from "@/lib/auth";
import { formatNaira } from "@/lib/card-pricing";
import {
  PAYMENT_STATUS_LABELS,
  type PaymentStatus,
} from "@/lib/partner-orders";

type Order = {
  id: string;
  reference: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  delivery_address: string;
  delivery_city: string;
  delivery_state: string;
  delivery_note: string | null;
  referral_code: string | null;
  self_purchase: boolean;
  subtotal_ngn: number;
  discount_ngn: number;
  delivery_ngn: number;
  total_ngn: number;
  payment_status: PaymentStatus;
  payment_method?: string | null;
  payment_reference?: string | null;
  receipt_url: string | null;
  receipt_uploaded_at: string | null;
  fulfilment_status: string;
  created_at: string;
};

type OrderCard = {
  id: string;
  order_id: string;
  tier: string;
  display_name: string;
  title: string | null;
  company: string | null;
  username: string | null;
  status: string;
};

const FULFILMENT = ["pending", "printing", "packed", "shipped", "delivered", "cancelled"];
const CARD_STATUSES = [
  "pending", "printing", "printed", "packed", "shipped", "delivered", "cancelled", "refunded",
];
const selectClass =
  "rounded-lg border border-border bg-background px-2 py-1.5 text-sm";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [cards, setCards] = useState<OrderCard[]>([]);
  const [denied, setDenied] = useState(false);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");

  const applyResult = useCallback(
    (res: { ok: boolean; status: number; data?: { orders: Order[]; cards: OrderCard[] } }) => {
      if (!res.ok) {
        if (res.status === 401 || res.status === 404) setDenied(true);
        setOrders([]);
        return;
      }
      setOrders(res.data?.orders ?? []);
      setCards(res.data?.cards ?? []);
    },
    [],
  );

  const load = useCallback(() => {
    fetchAdminJson<{ orders: Order[]; cards: OrderCard[] }>("/api/admin/orders").then(
      applyResult,
    );
  }, [applyResult]);

  useEffect(() => {
    let cancelled = false;
    fetchAdminJson<{ orders: Order[]; cards: OrderCard[] }>("/api/admin/orders").then(
      (res) => {
        if (!cancelled) applyResult(res);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [applyResult]);

  if (denied) notFound();

  async function act(orderId: string, body: Record<string, unknown>, label: string) {
    setBusy(orderId + label);
    const res = await sendAdminJson("/api/admin/orders", "PATCH", { orderId, ...body });
    setBusy("");
    if (!res.ok) {
      const data = res.data as { error?: string } | undefined;
      toast({ title: "Could not update order", description: data?.error ?? label });
      return;
    }
    toast({ title: label });
    load();
  }

  return (
    <AdminShell>
      <h1 className="font-heading text-2xl font-semibold text-navy-ink">Orders</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Confirm payment from the uploaded receipt plus the bank credit before
        printing. Marking an order delivered creates the partner commission.
      </p>

      {orders === null ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading orders...</p>
      ) : orders.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">No orders yet.</p>
      ) : (
        <div className="mt-6 space-y-4">
          {orders.map((order) => (
            <section key={order.id} className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-heading text-lg font-semibold text-navy-ink">
                    {order.reference} - {formatNaira(order.total_ngn)}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {order.contact_name} - {order.contact_email} - {order.contact_phone}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {order.delivery_address}, {order.delivery_city}, {order.delivery_state}
                    {order.delivery_note ? ` (${order.delivery_note})` : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Cards {formatNaira(order.subtotal_ngn)}
                    {order.discount_ngn > 0
                      ? ` - discount ${formatNaira(order.discount_ngn)} (${order.referral_code ?? ""}${order.self_purchase ? ", self-purchase" : ""})`
                      : ""}
                    {` + delivery ${formatNaira(order.delivery_ngn)}`}
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-medium">
                    {PAYMENT_STATUS_LABELS[order.payment_status] ?? order.payment_status}
                  </p>
                  <p className="text-muted-foreground">
                    {order.payment_method === "paystack" ||
                    (!order.payment_method && order.payment_reference)
                      ? "Paid via Paystack"
                      : order.receipt_url
                        ? "Bank transfer"
                        : "Payment pending"}
                  </p>
                  <p className="text-muted-foreground">{order.fulfilment_status}</p>
                </div>
              </div>

              <ul className="space-y-2 text-sm">
                {cards
                  .filter((c) => c.order_id === order.id)
                  .map((card) => (
                    <li key={card.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {card.display_name} ({card.tier})
                        {card.title ? ` - ${card.title}` : ""}
                        {card.company ? `, ${card.company}` : ""}
                        {card.username ? ` - @${card.username}` : ""}
                      </span>
                      <select
                        aria-label={`Status for ${card.display_name}`}
                        className={selectClass}
                        value={card.status}
                        onChange={(e) =>
                          act(order.id, {
                            action: "card_status",
                            cardId: card.id,
                            cardStatus: e.target.value,
                          }, "Card status updated")
                        }
                      >
                        {CARD_STATUSES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </li>
                  ))}
              </ul>

              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                {order.receipt_url && (
                  <a
                    href={order.receipt_url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-gold"
                  >
                    View receipt
                  </a>
                )}
                {order.payment_status === "receipt_uploaded" && (
                  <>
                    <Button
                      type="button"
                      disabled={busy !== ""}
                      onClick={() => act(order.id, { action: "confirm_payment" }, "Payment confirmed")}
                    >
                      Confirm payment
                    </Button>
                    <Input
                      aria-label="Rejection reason"
                      placeholder="Reason if rejecting"
                      className="max-w-xs"
                      value={reasons[order.id] ?? ""}
                      onChange={(e) =>
                        setReasons((r) => ({ ...r, [order.id]: e.target.value }))
                      }
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy !== ""}
                      onClick={() =>
                        act(order.id, {
                          action: "reject_payment",
                          reason: reasons[order.id] || undefined,
                        }, "Payment rejected")
                      }
                    >
                      Reject
                    </Button>
                  </>
                )}
                <label className="flex items-center gap-2 text-sm">
                  Fulfilment
                  <select
                    aria-label="Fulfilment status"
                    className={selectClass}
                    value={order.fulfilment_status}
                    onChange={(e) =>
                      act(order.id, {
                        action: "fulfilment_status",
                        status: e.target.value,
                      }, "Fulfilment updated")
                    }
                  >
                    {FULFILMENT.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
                {order.payment_status === "confirmed" && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy !== ""}
                    onClick={() => act(order.id, { action: "refund" }, "Order refunded")}
                  >
                    Refund
                  </Button>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
