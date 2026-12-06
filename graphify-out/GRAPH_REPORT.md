# Graph Report - Cafe-Workflow  (2026-12-06)

## Corpus Check
- 49 files · ~29,718 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: .example 1, (none) 1, .tsbuildinfo 1)

## Summary
- 292 nodes · 548 edges · 15 communities (13 shown, 2 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- query
- package.json
- OwnerAdminClient.tsx
- getSession
- crypto.ts
- postgres
- compilerOptions
- Design System Master File
- Page-Specific Rules
- Page-Specific Rules
- staff/route.ts
- scripts
- layout.tsx
- postcss.config.mjs

## God Nodes (most connected - your core abstractions)
1. `getSession()` - 26 edges
2. `query()` - 25 edges
3. `next` - 22 edges
4. `OwnerAdminClient()` - 19 edges
5. `compilerOptions` - 16 edges
6. `CustomerMenuClient()` - 10 edges
7. `scripts` - 9 edges
8. `formatRupees()` - 9 edges
9. `getPrimaryTenant()` - 9 edges
10. `resolveTableByToken()` - 9 edges

## Surprising Connections (you probably didn't know these)
- `AdminPage()` --calls--> `OwnerAdminClient()`  [EXTRACTED]
  src/app/admin/page.tsx → src/components/OwnerAdminClient.tsx
- `PrintTableCardPage()` --calls--> `getSession()`  [EXTRACTED]
  src/app/admin/print/[id]/page.tsx → src/lib/auth.ts
- `POST()` --calls--> `query()`  [EXTRACTED]
  src/app/api/admin/menu/route.ts → src/lib/db.ts
- `PATCH()` --calls--> `query()`  [EXTRACTED]
  src/app/api/admin/menu/route.ts → src/lib/db.ts
- `GET()` --calls--> `getSession()`  [EXTRACTED]
  src/app/api/admin/overview/route.ts → src/lib/auth.ts

## Import Cycles
- None detected.

## Communities (15 total, 2 thin omitted)

### Community 0 - "query"
Cohesion: 0.08
Nodes (38): nextConfig, next, GET(), getStartDateExpression(), PaymentFilter, TimeRange, GET(), dynamic (+30 more)

### Community 1 - "package.json"
Cohesion: 0.07
Nodes (37): dependencies, lucide-react@^0.511.0, next@^15.3.3, pg@^8.16.0, qrcode@^1.5.4, react@^19.1.0, react-dom@^19.1.0, devDependencies (+29 more)

### Community 2 - "OwnerAdminClient.tsx"
Cohesion: 0.09
Nodes (24): lucide-react, react, PlacedOrderState, Props, FssaiMark(), formatAnimatedRupees(), interpolateWholeCount(), OrderLedgerRow (+16 more)

### Community 3 - "getSession"
Cohesion: 0.12
Nodes (18): AdminPage(), dynamic, csvCell(), GET(), PATCH(), POST(), sanitizeImageUrl(), dynamic (+10 more)

### Community 4 - "crypto.ts"
Cohesion: 0.16
Nodes (12): PATCH(), sanitizeImage(), PATCH(), POST(), loadEnvFile(), seed(), createSignedToken(), generateTableToken() (+4 more)

### Community 5 - "postgres"
Cohesion: 0.11
Nodes (18): POSTGRES_DB, POSTGRES_PASSWORD, POSTGRES_USER, interval, retries, test, timeout, container_name (+10 more)

### Community 6 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 7 - "Design System Master File"
Cohesion: 0.12
Nodes (16): Additional Forbidden Patterns, Anti-Patterns (Do NOT Use), Buttons, Cards, Color Palette, Component Specs, Design System Master File, Global Rules (+8 more)

### Community 8 - "Page-Specific Rules"
Cohesion: 0.20
Nodes (9): Cafe Admin Page Overrides, Color Overrides, Component Overrides, Layout Overrides, Page-Specific Components, Page-Specific Rules, Recommendations, Spacing Overrides (+1 more)

### Community 9 - "Page-Specific Rules"
Cohesion: 0.20
Nodes (9): Color Overrides, Component Overrides, Layout Overrides, Page-Specific Components, Page-Specific Rules, Recommendations, Spacing Overrides, Staff Kds Page Overrides (+1 more)

### Community 10 - "staff/route.ts"
Cohesion: 0.38
Nodes (8): DELETE(), POST(), DELETE(), POST(), clearSessionCookie(), isHttpsRequest(), setSessionCookie(), verifySecret()

### Community 11 - "scripts"
Cohesion: 0.22
Nodes (9): scripts, build, db:down, db:seed, db:up, dev, lint, start (+1 more)

### Community 12 - "layout.tsx"
Cohesion: 0.25
Nodes (5): alexBrush, dmSans, metadata, oswald, viewport

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `query` to `package.json`, `OwnerAdminClient.tsx`, `getSession`, `crypto.ts`, `staff/route.ts`, `layout.tsx`?**
  _High betweenness centrality (0.171) - this node is a cross-community bridge._
- **Should `query` be split into smaller, more focused modules?**
  _Cohesion score 0.08106219426974144 - nodes in this community are weakly interconnected._
- **Why does `OwnerAdminClient()` connect `OwnerAdminClient.tsx` to `getSession`?**
  _High betweenness centrality (0.051) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06923076923076923 - nodes in this community are weakly interconnected._
- **Why does `scripts` connect `scripts` to `package.json`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `OwnerAdminClient.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08717948717948718 - nodes in this community are weakly interconnected._
- **Should `getSession` be split into smaller, more focused modules?**
  _Cohesion score 0.12413793103448276 - nodes in this community are weakly interconnected._