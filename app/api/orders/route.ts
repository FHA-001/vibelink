import { NextResponse, after } from "next/server";
import { sendPush } from "@/lib/notify";
import {
  EMAIL_RE,
  optionalText,
  orderReference,
  requireUser,
  text,
} from "@/lib/orders-server";
import {
  DELIVERY_AREA_MESSAGE,
  DELIVERY_FEE_NGN,
  MAX_OPEN_ORDERS,
  SINGLE_TIER_MAX_CARDS,
  TEAM_MIN_CARDS,
  isDeliveryAreaServed,
  priceOrder,
  type CardTier,
} from "@/lib/partner-orders";
import { CARD_PRICES } from "@/lib/card-pricing";
import {
  MAX_CART_CARDS,
  MAX_CART_LINES,
  MAX_LINE_QUANTITY,
  designToSnapshot,
  validateDesignInput,
} from "@/lib/order-cart";
import type { CardDesign } from "@/lib/card-design";
import {
  findUsableOneTimeCode,
  releaseOneTimeCode,
  reserveOneTimeCode,
} from "@/lib/one-time-codes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIERS: CardTier[] = ["essential", "premium", "team"];

type CardInput = {
  displayName: string;
  title: string | null;
  company: string | null;
  username: string | null;
};

function parseCards(value: unknown, quantity: number): CardInput[] | null {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value) || value.length !== quantity) return null;
  const cards: CardInput[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return null;
    const row = entry as Record<string, unknown>;
    const displayName = text(row.displayName, 80);
    if (!displayName) return null;
    cards.push({
      displayName,
      title: optionalText(row.title, 80),
      company: optionalText(row.company, 120),
      username: optionalText(row.username, 40)?.replace(/^@/, "") ?? null,
    });
  }
  return cards;
}

type OrderLine = { design: CardDesign; quantity: number };

/**
 * Multi-design lines from the order cart: up to MAX_CART_LINES different
 * designs (all the customer's own, Essential/Premium only), 1-4 copies
 * of each, MAX_CART_CARDS cards in total. Every design is validated
 * server-side; nothing about tier, layout, colours or logo is trusted
 * from the browser. Returns an error message instead of lines.
 */
function parseLines(value: unknown): { lines: OrderLine[] } | { error: string } {
  if (!Array.isArray(value) || value.length === 0) {
    return { error: "Add at least one design to your order" };
  }
  if (value.length > MAX_CART_LINES) {
    return { error: `One order can hold up to ${MAX_CART_LINES} different designs` };
  }
  const lines: OrderLine[] = [];
  let total = 0;
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return { error: "One of the card designs is missing" };
    }
    const row = entry as Record<string, unknown>;
    const quantity = row.quantity;
    if (
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_LINE_QUANTITY
    ) {
      return {
        error: `Each design can have 1 to ${MAX_LINE_QUANTITY} copies in one order`,
      };
    }
    const validated = validateDesignInput(row.design);
    if (!validated.ok) return { error: validated.error };
    total += quantity;
    lines.push({ design: validated.design, quantity });
  }
  if (total > MAX_CART_CARDS) {
    return { error: `One order can hold up to ${MAX_CART_CARDS} cards` };
  }
  return { lines };
}

/** The signed-in customer's own orders, newest first, with their cards. */
export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (!auth) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { supabase, user } = auth;

  const { data: orders, error } = await supabase
    .from("orders")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("Orders load failed:", error.code);
    return NextResponse.json({ error: "Could not load your orders" }, { status: 500 });
  }

  const ids = (orders ?? []).map((o) => o.id as string);
  const { data: cards } = ids.length
    ? await supabase.from("order_cards").select("*").in("order_id", ids)
    : { data: [] };

  return NextResponse.json(
    { orders: orders ?? [], cards: cards ?? [] },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Create an order. Account required. Three shapes:
 * - lines: several different designs from the order cart in ONE order
 *   (each design validated and snapshotted per card, one delivery fee).
 * - Essential/Premium: quantity of the customer's saved design.
 * - Team: min 5 cards, one entry per person, all using the saved
 *   (Premium-level) design.
 * Payment is manual bank transfer - the order starts awaiting_receipt.
 */
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { supabase, user } = auth;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Multi-design cart order, or the existing single saved-design order.
  let lines: OrderLine[] | null = null;
  if (body.lines !== undefined) {
    const parsed = parseLines(body.lines);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    lines = parsed.lines;
  }

  const tier = body.tier as CardTier;
  const quantity = body.quantity;
  if (!lines) {
    if (!TIERS.includes(tier)) {
      return NextResponse.json({ error: "Choose a card type" }, { status: 400 });
    }
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > 200) {
      return NextResponse.json({ error: "Invalid quantity" }, { status: 400 });
    }
    if (tier === "team" && quantity < TEAM_MIN_CARDS) {
      return NextResponse.json(
        { error: `Team orders need at least ${TEAM_MIN_CARDS} cards` },
        { status: 400 },
      );
    }
    // Essential/Premium are single-person cards; 5+ of one design is Team.
    if (tier !== "team" && quantity > SINGLE_TIER_MAX_CARDS) {
      return NextResponse.json(
        { error: `For ${TEAM_MIN_CARDS} or more cards, please choose Team` },
        { status: 400 },
      );
    }
  }

  // Open-order limit: unpaid orders cannot pile up. Prices are never
  // taken from the browser - priceOrder recomputes from CARD_PRICES.
  const { count: openOrders } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .in("payment_status", ["awaiting_receipt", "rejected"]);
  if ((openOrders ?? 0) >= MAX_OPEN_ORDERS) {
    return NextResponse.json(
      {
        error:
          "You already have open orders awaiting payment. Please finish or contact us about one first.",
      },
      { status: 400 },
    );
  }

  const contactName = text(body.contactName, 160);
  const contactEmail = text(body.contactEmail, 254);
  const contactPhone = text(body.contactPhone, 32);
  const deliveryAddress = text(body.deliveryAddress, 500);
  const deliveryCity = text(body.deliveryCity, 120);
  const deliveryState = text(body.deliveryState, 120);
  const deliveryNote = optionalText(body.deliveryNote, 500);
  if (!contactName || !contactEmail || !EMAIL_RE.test(contactEmail) || !contactPhone) {
    return NextResponse.json({ error: "Check your contact details" }, { status: 400 });
  }
  if (!deliveryAddress || !deliveryCity || !deliveryState) {
    return NextResponse.json({ error: "Check your delivery address" }, { status: 400 });
  }
  if (!isDeliveryAreaServed(deliveryState)) {
    return NextResponse.json({ error: DELIVERY_AREA_MESSAGE }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("username, full_name")
    .eq("id", user.id)
    .maybeSingle();

  // One order_cards row per physical card, each carrying its own design
  // snapshot (snake_case, cardDesignFromRow-shaped) so later design
  // edits never change what gets printed, and per-card commission on
  // delivery counts every card exactly as before.
  type OrderCardRow = {
    tier: CardTier;
    unit_price_ngn: number;
    display_name: string;
    title: string | null;
    company: string | null;
    username: string | null;
    design: Record<string, unknown>;
    status: string;
  };
  let orderCards: OrderCardRow[];
  // orders.design_snapshot keeps the (first) design for back-compat;
  // order_cards.design is the per-card truth.
  let designSnapshot: Record<string, unknown>;
  let priceItems: { tier: CardTier; quantity: number }[];

  if (lines) {
    // Cart designs were validated above; no saved design is needed.
    orderCards = lines.flatMap((line) => {
      const snapshot = designToSnapshot(line.design);
      return Array.from({ length: line.quantity }, () => ({
        tier: line.design.tier,
        unit_price_ngn: CARD_PRICES[line.design.tier],
        display_name: line.design.displayName,
        title: line.design.title || null,
        company: line.design.company || null,
        username: profile?.username ?? null,
        design: snapshot,
        status: "pending",
      }));
    });
    designSnapshot = designToSnapshot(lines[0].design);
    priceItems = lines.map((line) => ({
      tier: line.design.tier,
      quantity: line.quantity,
    }));
  } else {
    const singleQuantity = quantity as number;
    // The order is built from the saved design, snapshotted so later
    // design edits never change what gets printed.
    const { data: design } = await supabase
      .from("card_designs")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!design) {
      return NextResponse.json(
        { error: "Save a card design first, then order it" },
        { status: 400 },
      );
    }
    if (tier !== "team" && design.tier !== tier) {
      return NextResponse.json(
        { error: `Your saved design is ${design.tier}. Save a ${tier} design first.` },
        { status: 400 },
      );
    }

    // Per-card details: team entries come from the form; single-tier
    // orders repeat the saved design's name/title/company.
    let cards = parseCards(body.cards, singleQuantity);
    if (tier === "team" && !cards) {
      return NextResponse.json(
        { error: "Add the name for every team card" },
        { status: 400 },
      );
    }
    if (!cards) {
      cards = Array.from({ length: singleQuantity }, () => ({
        displayName: (design.display_name as string) || profile?.full_name || contactName,
        title: (design.title as string | null) ?? null,
        company: (design.company as string | null) ?? null,
        username: profile?.username ?? null,
      }));
    }

    designSnapshot = { ...design };
    delete designSnapshot.user_id;
    orderCards = cards.map((card) => ({
      tier,
      unit_price_ngn: CARD_PRICES[tier],
      display_name: card.displayName,
      title: card.title,
      company: card.company,
      username: card.username,
      design: designSnapshot,
      status: "pending",
    }));
    priceItems = [{ tier, quantity: singleQuantity }];
  }

  // Referral code: validated server-side, discount from the partner row.
  const referralCode = optionalText(body.referralCode, 32)?.toUpperCase() ?? null;
  let partnerId: string | null = null;
  let oneTimeCodeId: string | null = null;
  let discountPercent = 0;
  let selfPurchase = false;
  if (referralCode) {
    const { data: partner } = await supabase
      .from("partners")
      .select("id, email, discount_percent, status")
      .eq("code", referralCode)
      .maybeSingle();
    if (!partner || partner.status !== "active") {
      // Not a partner code - maybe an admin one-time coupon. It is
      // only RESERVED here; it is consumed when payment is confirmed,
      // so a fake receipt upload can never burn it.
      const oneTime = await findUsableOneTimeCode(supabase, referralCode);
      if (!oneTime) {
        return NextResponse.json({ error: "That referral code is not valid" }, { status: 400 });
      }
      oneTimeCodeId = oneTime.id;
      discountPercent = oneTime.discount_percent;
    } else {
    partnerId = partner.id as string;
    discountPercent = partner.discount_percent as number;
    // Clause 4.3: partner/staff buying for themselves - discount yes,
    // commission no. Matched on the partner's email vs the account email.
    selfPurchase =
      typeof partner.email === "string" &&
      typeof user.email === "string" &&
      partner.email.toLowerCase() === user.email.toLowerCase();
    }
  }

  let priced;
  try {
    priced = priceOrder(priceItems, {
      discountPercent,
      deliveryNgn: DELIVERY_FEE_NGN,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not price this order" },
      { status: 400 },
    );
  }

  // Insert order (retry once on a reference collision), then its cards.
  let order: Record<string, unknown> | null = null;
  // design_snapshot column arrives with partner-orders-hardening.sql;
  // until Faisal runs it, retry without it (order_cards already snapshot).
  let includeSnapshot = true;
  for (let attempt = 0; attempt < 4 && !order; attempt++) {
    const { data, error } = await supabase
      .from("orders")
      .insert({
        ...(includeSnapshot ? { design_snapshot: designSnapshot } : {}),
        reference: orderReference(),
        user_id: user.id,
        contact_name: contactName,
        contact_email: contactEmail,
        contact_phone: contactPhone,
        delivery_address: deliveryAddress,
        delivery_city: deliveryCity,
        delivery_state: deliveryState,
        delivery_note: deliveryNote,
        partner_id: partnerId,
        referral_code: referralCode,
        self_purchase: selfPurchase,
        subtotal_ngn: priced.subtotalNgn,
        discount_ngn: priced.discountNgn,
        delivery_ngn: priced.deliveryNgn,
        total_ngn: priced.totalNgn,
        payment_status: "awaiting_receipt",
        fulfilment_status: "pending",
      })
      .select("*")
      .single();
    if (!error) order = data;
    else if (
      includeSnapshot &&
      (error.code === "PGRST204" || error.code === "42703")
    ) {
      includeSnapshot = false;
    } else if (error.code !== "23505") {
      console.error("Order create failed:", error.code);
      return NextResponse.json({ error: "Could not create your order" }, { status: 500 });
    }
  }
  if (!order) {
    return NextResponse.json({ error: "Could not create your order" }, { status: 500 });
  }

  // Atomically hold the one-time code for this order. If another
  // order grabbed it first, cancel this order - the discount must
  // never be honoured twice.
  if (oneTimeCodeId) {
    const reserved = await reserveOneTimeCode(
      supabase,
      oneTimeCodeId,
      order.id as string,
    );
    if (!reserved) {
      await supabase.from("orders").delete().eq("id", order.id);
      return NextResponse.json(
        { error: "That code has just been used. Please remove it and try again." },
        { status: 409 },
      );
    }
  }

  const { error: cardsError } = await supabase.from("order_cards").insert(
    orderCards.map((card) => ({ order_id: order.id, ...card })),
  );
  if (cardsError) {
    console.error("Order cards create failed:", cardsError.code);
    await releaseOneTimeCode(supabase, order.id as string);
    await supabase.from("orders").delete().eq("id", order.id);
    return NextResponse.json({ error: "Could not create your order" }, { status: 500 });
  }

  // Alert admins after the response; never block or fail the order.
  after(async () => {
    try {
      await sendPush({
        title: "New order placed",
        body: "A new card order was placed. Tap to view.",
        url: "/admin/orders",
        tag: "new-order",
      });
    } catch {
      // sendPush already swallows errors; this is belt and braces.
    }
  });

  return NextResponse.json(
    { order },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
