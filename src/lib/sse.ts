import { OrderEventPayload, subscribeTenantOrders } from './events';

export function createTenantSseResponse(params: {
  tenantId: string;
  signal: AbortSignal;
  filter?: (event: OrderEventPayload) => boolean;
  onEventData: () => Promise<unknown>;
}): Response {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const safeSend = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };

      // Flush initial comment immediately so proxies/browsers start streaming without buffering
      safeSend(': connected\n\n');

      const pushSnapshot = async (eventName: string) => {
        try {
          const data = await params.onEventData();
          safeSend(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
        } catch (err) {
          console.error('SSE snapshot error:', err);
        }
      };

      await pushSnapshot('snapshot');

      const unsubscribe = subscribeTenantOrders(params.tenantId, (evt) => {
        if (params.filter && !params.filter(evt)) return;
        void pushSnapshot(evt.type);
      });

      const heartbeat = setInterval(() => {
        safeSend(': ping\n\n');
      }, 10_000);

      params.signal.addEventListener('abort', () => {
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, no-transform, must-revalidate',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Content-Encoding': 'none',
    },
  });
}
