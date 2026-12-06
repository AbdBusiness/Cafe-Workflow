export interface PricedMenuItem {
  id: string;
  name: string;
  pricePaise: number;
  isAvailable: boolean;
}

export interface RequestedOrderItem {
  menuItemId: string;
  quantity: number;
}

export interface ComputedOrderLine {
  menuItemId: string;
  name: string;
  quantity: number;
  unitPricePaise: number;
  lineTotalPaise: number;
}

/**
 * Authoritative server-side order calculation.
 * Ignores any client prices and rejects unavailable or invalid items.
 */
export function computeOrderTotal(
  catalog: PricedMenuItem[],
  requested: RequestedOrderItem[]
): { lines: ComputedOrderLine[]; subtotalPaise: number } {
  if (!Array.isArray(requested) || requested.length === 0) {
    throw new Error('Order must include at least one item');
  }

  const catalogMap = new Map(catalog.map((item) => [item.id, item]));
  const merged = new Map<string, number>();

  for (const entry of requested) {
    if (!entry || typeof entry.menuItemId !== 'string') {
      throw new Error('Invalid menu item reference');
    }
    const qty = Number(entry.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      throw new Error('Item quantity must be an integer between 1 and 50');
    }
    merged.set(entry.menuItemId, (merged.get(entry.menuItemId) ?? 0) + qty);
  }

  const lines: ComputedOrderLine[] = [];
  let subtotalPaise = 0;

  for (const [menuItemId, quantity] of merged.entries()) {
    const item = catalogMap.get(menuItemId);
    if (!item) {
      throw new Error(`Menu item not found: ${menuItemId}`);
    }
    if (!item.isAvailable) {
      throw new Error(`Item is currently sold out: ${item.name}`);
    }
    const lineTotalPaise = item.pricePaise * quantity;
    subtotalPaise += lineTotalPaise;
    lines.push({
      menuItemId: item.id,
      name: item.name,
      quantity,
      unitPricePaise: item.pricePaise,
      lineTotalPaise,
    });
  }

  return { lines, subtotalPaise };
}

export function formatRupees(paise: number): string {
  const rupees = paise / 100;
  return Number.isInteger(rupees) ? `₹${rupees}` : `₹${rupees.toFixed(2)}`;
}

export function buildUpiUri(params: {
  vpa: string;
  merchantName: string;
  amountPaise: number;
  orderNumber: number;
}): string {
  const amount = (params.amountPaise / 100).toFixed(2);
  const query = new URLSearchParams({
    pa: params.vpa,
    pn: params.merchantName,
    am: amount,
    cu: 'INR',
    tr: `ORD-${params.orderNumber}`,
    tn: `Cafe Order #${params.orderNumber}`,
  });
  return `upi://pay?${query.toString()}`;
}
