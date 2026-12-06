# Graph Report - Cafe-Workflow  (2026-12-07)

## Corpus Check
- 52 files · ~26,239 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: .example 1, (none) 1, .css 1)

## Summary
- 331 nodes · 718 edges · 15 communities (13 shown, 2 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `d65049c6`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- getSession
- package.json
- OwnerAdminClient.tsx
- getSession
- crypto.ts
- postgres
- compilerOptions
- OwnerAdminClient
- schema.sql
- api/orders/route.ts
- [id]/events/route.ts
- privacy/page.tsx
- layout.tsx
- postcss.config.mjs

## God Nodes (most connected - your core abstractions)
1. `getSession()` - 38 edges
2. `query()` - 35 edges
3. `next` - 28 edges
4. `OwnerAdminClient()` - 26 edges
5. `compilerOptions` - 16 edges
6. `getPrimaryTenant()` - 13 edges
7. `CustomerMenuClient()` - 12 edges
8. `StaffKdsClient()` - 12 edges
9. `tenants` - 11 edges
10. `formatRupees()` - 10 edges

## Surprising Connections (you probably didn't know these)
- `AdminPage()` --calls--> `OwnerAdminClient()`  [EXTRACTED]
  src/app/admin/page.tsx → src/components/OwnerAdminClient.tsx
- `POST()` --calls--> `getSession()`  [EXTRACTED]
  src/app/api/admin/integrations/whatsapp/route.ts → src/lib/auth.ts
- `POST()` --calls--> `query()`  [EXTRACTED]
  src/app/api/admin/integrations/whatsapp/route.ts → src/lib/db.ts
- `GET()` --calls--> `fetchTableOccupancy()`  [EXTRACTED]
  src/app/api/admin/overview/route.ts → src/lib/orders.ts
- `GET()` --calls--> `getTenantMenu()`  [EXTRACTED]
  src/app/api/admin/overview/route.ts → src/lib/tenant.ts

## Import Cycles
- None detected.

## Communities (15 total, 2 thin omitted)

### Community 0 - "getSession"
Cohesion: 0.08
Nodes (42): nextConfig, next, AdminPage(), dynamic, dynamic, PrintTableCardPage(), GET(), PATCH() (+34 more)

### Community 1 - "package.json"
Cohesion: 0.06
Nodes (41): dependencies, next@^15.3.3, pg@^8.16.0, qrcode@^1.5.4, react-dom@^19.1.0, devDependencies, postcss@^8.5.3, tailwindcss@^4.1.7 (+33 more)

### Community 2 - "OwnerAdminClient.tsx"
Cohesion: 0.08
Nodes (41): lucide-react@^0.511.0, react@^19.1.0, lucide-react, react, GET(), dynamic, TableMenuPage(), BrowseMenuPage() (+33 more)

### Community 3 - "getSession"
Cohesion: 0.14
Nodes (15): dynamic, GET(), runtime, GET(), dynamic, KitchenPage(), dynamic, HomePage() (+7 more)

### Community 4 - "crypto.ts"
Cohesion: 0.17
Nodes (17): POST(), DELETE(), POST(), DELETE(), POST(), clearSessionCookie(), isHttpsRequest(), setSessionCookie() (+9 more)

### Community 5 - "postgres"
Cohesion: 0.11
Nodes (18): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, timeout, container_name (+10 more)

### Community 6 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 7 - "OwnerAdminClient"
Cohesion: 0.11
Nodes (3): OwnerAdminClient(), handleMenuItemPhotoChange(), compressImageToDataUrl()

### Community 8 - "schema.sql"
Cohesion: 0.24
Nodes (17): cafe_tables, crm_campaigns, customers, idx_cafe_tables_token, idx_customers_tenant, idx_menu_items_tenant, idx_orders_session, idx_orders_tenant_status (+9 more)

### Community 9 - "api/orders/route.ts"
Cohesion: 0.22
Nodes (13): CreateOrderBody, initialPaymentStatus(), normalizePhone(), POST(), normalizePhoneCandidates(), POST(), PrivacyRequestBody, withTransaction() (+5 more)

### Community 10 - "[id]/events/route.ts"
Cohesion: 0.26
Nodes (8): dynamic, GET(), runtime, getBus(), globalForEvents, OrderEventPayload, subscribeTenantOrders(), createTenantSseResponse()

### Community 11 - "privacy/page.tsx"
Cohesion: 0.38
Nodes (4): dynamic, PrivacyPolicyPage(), PrivacyAction, PrivacyOptOutClient()

### Community 12 - "layout.tsx"
Cohesion: 0.17
Nodes (9): alexBrush, cormorantGaramond, dmSans, fraunces, ibmPlexMono, instrumentSerif, metadata, oswald (+1 more)

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `getSession` to `package.json`, `OwnerAdminClient.tsx`, `getSession`, `crypto.ts`, `api/orders/route.ts`, `[id]/events/route.ts`, `privacy/page.tsx`, `layout.tsx`?**
  _High betweenness centrality (0.212) - this node is a cross-community bridge._
- **Should `getSession` be split into smaller, more focused modules?**
  _Cohesion score 0.0825136612021858 - nodes in this community are weakly interconnected._
- **Why does `OwnerAdminClient()` connect `OwnerAdminClient` to `getSession`, `OwnerAdminClient.tsx`?**
  _High betweenness centrality (0.083) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.0627177700348432 - nodes in this community are weakly interconnected._
- **Why does `getSession()` connect `getSession` to `getSession`, `crypto.ts`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `OwnerAdminClient.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08244897959183674 - nodes in this community are weakly interconnected._
- **Should `getSession` be split into smaller, more focused modules?**
  _Cohesion score 0.14153846153846153 - nodes in this community are weakly interconnected._