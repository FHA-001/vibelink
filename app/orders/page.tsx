"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Navigation } from "@/components/navigation";
import { Footer } from "@/components/footer";
import { BottomNav } from "@/components/bottom-nav";
import { PaymentPanel, authToken } from "@/components/orders/payment-panel";
import { toast } from "@/components/ui/use-toast";
import { PageIn, Stagger, StaggerItem } from "@/components/motion";
import { EmptyState } from "@/components/empty-state";
import { PackageOpen } from "lucide-react";
import { formatNaira } from "@/lib/card-pricing";
import {
  PAYMENT_STATUS_LABELS,
  type PaymentStatus,
} from "@/lib/partner-orders";

type Order = {
  id: string;
  reference: string;
  total_ngn: number;
  subtotal_ngn: number;
  discount_ngn: number;
  delivery_ngn: number;
  payment_status: PaymentStatus;
  payment_rejected_reason: string | null;
  fulfilment_status: string;
  referral_code: string | null;
  created_at: string;
};

type OrderCard = {
  id: string;
  order_id: string;
  tier: string;
  display_name: string;
  status: string;
};

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [cards, setCards] = useState<OrderCard[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const token = await authToken();
    if (!token) return null;
    const res = await fetch("/api/orders", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return "error" as const;
    return (await res.json()) as { orders: Order[]; cards: OrderCard[] };
  }, []);

  const refresh = useCallback(() => {
    load().then((result) => {
      if (result === null) router.push("/signin?next=/orders");
      else if (result === "error") {
        setError("Could not load your orders.");
        setOrders([]);
      } else {
        setOrders(result.orders);
        setCards(result.cards);
      }
    });
  }, [load, router]);

  // Returning from Paystack: verify server-side, then reload orders.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get("reference") ?? params.get("trxref");
    if (params.get("paystack") !== "return" || !reference) return;
    window.history.replaceState(null, "", "/orders");
    (async () => {
      const token = await authToken();
      if (!token) return;
      const res = await fetch("/api/paystack/verify", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reference }),
      });
      if (res.ok) {
        toast({
          title: "Payment confirmed",
          description: "Thank you - your order is confirmed and queued for printing.",
        });
      } else {
        toast({
          title: "Payment not confirmed yet",
          description:
            "If you completed payment, give it a moment and refresh. The webhook may still confirm it.",
        });
      }
      refresh();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    load().then((result) => {
      if (cancelled) return;
      if (result === null) router.push("/signin?next=/orders");
      else if (result === "error") {
        setError("Could not load your orders.");
        setOrders([]);
      } else {
        setOrders(result.orders);
        setCards(result.cards);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [load, router]);

  return (
    <div className="page-canvas flex min-h-screen flex-col">
      <Navigation />
      <main id="main-content" className="flex-1 px-4 pb-16 pt-24 sm:px-6 sm:pt-28">
        <PageIn className="mx-auto max-w-2xl space-y-6">
          <div className="flex items-center justify-between gap-4">
            <h1 className="font-heading text-2xl font-semibold text-navy-ink">My orders</h1>
            <Link href="/checkout" className="inline-flex min-h-11 items-center font-semibold text-gold">
              New order
            </Link>
          </div>

          {orders === null ? (
            <p className="text-sm text-muted-foreground">Loading your orders...</p>
          ) : orders.length === 0 ? (
            <EmptyState
              icon={<PackageOpen aria-hidden="true" />}
              title={error ? "Could not load your orders" : "No orders yet"}
              description={
                error || "Design your card, then order it here. Your orders will show up on this page."
              }
              action={
                <Link href="/checkout" className="inline-flex min-h-11 items-center font-semibold text-gold">
                  Go to checkout
                </Link>
              }
            />
          ) : (
            <Stagger className="space-y-6">
            {orders.map((order) => (
              <StaggerItem key={order.id}>
              <section className="lift space-y-3 rounded-2xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-lg font-semibold text-navy-ink">
                      {order.reference}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {new Date(order.created_at).toLocaleDateString("en-NG", {
                        day: "numeric", month: "short", year: "numeric",
                      })}
                      {order.referral_code ? ` - code ${order.referral_code}` : ""}
                    </p>
                  </div>
                  <p className="text-lg font-semibold">{formatNaira(order.total_ngn)}</p>
                </div>
                <p className="text-sm">
                  <span className="font-medium">Payment:</span>{" "}
                  {PAYMENT_STATUS_LABELS[order.payment_status] ?? order.payment_status}
                </p>
                <p className="text-sm">
                  <span className="font-medium">Delivery:</span>{" "}
                  {order.fulfilment_status}
                </p>
                {order.payment_status === "rejected" && order.payment_rejected_reason && (
                  <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
                    {order.payment_rejected_reason}
                  </p>
                )}
                <ul className="space-y-1 text-sm text-muted-foreground">
                  {cards
                    .filter((c) => c.order_id === order.id)
                    .map((card) => (
                      <li key={card.id} className="flex justify-between gap-4">
                        <span>
                          {card.display_name} ({card.tier})
                        </span>
                        <span>{card.status}</span>
                      </li>
                    ))}
                </ul>
                {["awaiting_receipt", "rejected"].includes(order.payment_status) && (
                  <PaymentPanel
                    orderId={order.id}
                    reference={order.reference}
                    totalNgn={order.total_ngn}
                    onUploaded={refresh}
                  />
                )}
              </section>
              </StaggerItem>
            ))}
            </Stagger>
          )}
        </PageIn>
      </main>
      <Footer />
      {/* Clearance so the fixed BottomNav never covers the footer */}
      <div aria-hidden="true" className="h-20 bg-navy md:h-24" />
      <BottomNav />
    </div>
  );
}
