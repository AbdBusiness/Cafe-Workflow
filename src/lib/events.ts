import { EventEmitter } from 'node:events';

export type OrderEventPayload = {
  type: 'order_created' | 'order_updated';
  tenantId: string;
  orderId: string;
};

const globalForEvents = globalThis as unknown as { orderBus?: EventEmitter };

function getBus(): EventEmitter {
  if (!globalForEvents.orderBus) {
    globalForEvents.orderBus = new EventEmitter();
    globalForEvents.orderBus.setMaxListeners(100);
  }
  return globalForEvents.orderBus;
}

export function publishOrderEvent(event: OrderEventPayload): void {
  getBus().emit(`tenant:${event.tenantId}`, event);
}

export function subscribeTenantOrders(
  tenantId: string,
  handler: (event: OrderEventPayload) => void
): () => void {
  const bus = getBus();
  const channel = `tenant:${tenantId}`;
  bus.on(channel, handler);
  return () => {
    bus.off(channel, handler);
  };
}
