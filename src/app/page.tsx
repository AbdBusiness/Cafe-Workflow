import Link from 'next/link';
import { ArrowRight, Clock, ExternalLink, MapPin, QrCode, Star } from 'lucide-react';
import { getPrimaryTenant } from '@/lib/tenant';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const tenant = await getPrimaryTenant();

  if (!tenant) {
    return (
      <main className="mx-auto max-w-xl p-8 text-center">
        <h1 className="font-display text-2xl font-semibold text-[#1C1917]">Cafe-Workflow Setup Required</h1>
        <p className="mt-2 text-sm text-[#57534E]">
          Run <code className="rounded bg-[#F3EDE3] px-2 py-1">npm run db:seed</code> to initialize the cafe.
        </p>
      </main>
    );
  }

  const tables = await query<{ table_label: string; table_token: string }>(
    'SELECT table_label, table_token FROM cafe_tables WHERE tenant_id = $1 AND is_active = TRUE ORDER BY table_label ASC',
    [tenant.id]
  );

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1C1917]">
      {/* Editorial Header */}
      <header className="sticky top-0 z-30 border-b border-[#E7E0D6] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-3">
            {tenant.logo_url && (
              <img
                src={tenant.logo_url}
                alt={`${tenant.name} logo`}
                className="h-10 w-10 rounded-full border border-[#E7E0D6] object-cover"
              />
            )}
            <div>
              <span className="font-display block text-xl font-semibold tracking-tight text-[#1C1917]">
                {tenant.name}
              </span>
              <span className="block text-xs text-[#57534E]">
                {tenant.address.split(',')[0]} &bull; Specialty Coffee &amp; Bistro
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/menu"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1C1917] px-5 text-sm font-semibold text-[#FAF7F2] transition hover:bg-[#9A5B13]"
            >
              Explore Menu
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
        {/* Full-Bleed Hero Banner */}
        <section className="relative flex min-h-[440px] items-end overflow-hidden rounded-[28px] border border-[#E7E0D6] bg-[#1C1917] shadow-lg sm:min-h-[500px]">
          <img
            src={tenant.cover_url || '/images/hero-cafe.jpg'}
            alt={`${tenant.name} sunlit cafe interior`}
            className="absolute inset-0 h-full w-full object-cover opacity-65"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(28,25,23,0.12) 0%, rgba(28,25,23,0.88) 100%)',
            }}
          />
          <div className="relative z-10 max-w-2xl p-6 text-[#FAF7F2] sm:p-12">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#FDE68A]/40 bg-[#1C1917]/60 px-3.5 py-1 text-xs font-semibold text-[#FDE68A]">
              <Star className="h-3.5 w-3.5 fill-[#FDE68A]" aria-hidden="true" />
              <span className="num">{tenant.google_rating}</span> Rated on Google &bull; {tenant.address.split(',')[0]}
            </div>

            <h1 className="font-display mt-4 text-4xl font-semibold uppercase leading-[1.05] tracking-tight sm:text-5xl">
              Santorini Mornings, Artisan Coffee &amp; Woodfire Plates.
            </h1>
            <span className="font-script mt-1.5 block text-3xl text-[#FDE68A] sm:text-4xl">
              A taste worth remembering
            </span>
            <p className="mt-3 max-w-xl text-base text-[#E7E5E4]">{tenant.tagline}</p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/menu"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#FAF7F2] px-6 text-sm font-bold text-[#1C1917] transition hover:bg-[#FDE68A]"
              >
                Explore Digital Menu
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              {tenant.google_reviews_url && (
                <a
                  href={tenant.google_reviews_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-[#FAF7F2]/45 bg-[#1C1917]/50 px-6 text-sm font-semibold text-[#FAF7F2] backdrop-blur-sm transition hover:bg-[#1C1917]/80"
                >
                  Google Reviews
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </section>

        {/* Signature Craft Trio */}
        <section className="mt-10">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <span className="font-script block text-2xl text-[#9A5B13]">Curated Kitchen</span>
              <h2 className="font-display mt-0.5 text-2xl font-semibold uppercase tracking-tight text-[#1C1917] sm:text-3xl">
                Signature Craft
              </h2>
            </div>
            <Link href="/menu" className="text-sm font-semibold text-[#9A5B13] hover:underline">
              Full Menu &rarr;
            </Link>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <article className="overflow-hidden rounded-[22px] border border-[#E7E0D6] bg-white shadow-sm">
              <img
                src="/images/cold-coffee.jpg"
                alt="Specialty Cold Brews"
                className="h-56 w-full object-cover"
                loading="lazy"
              />
              <div className="p-5">
                <h3 className="font-display text-xl font-semibold text-[#1C1917]">Specialty Cold Brews</h3>
                <p className="mt-1.5 text-sm text-[#57534E]">
                  Single-origin Chikmagalur roast shaken over crystal ice with velvet cream.
                </p>
              </div>
            </article>

            <article className="overflow-hidden rounded-[22px] border border-[#E7E0D6] bg-white shadow-sm">
              <img
                src="/images/sandwich.jpg"
                alt="Artisan Sourdough"
                className="h-56 w-full object-cover"
                loading="lazy"
              />
              <div className="p-5">
                <h3 className="font-display text-xl font-semibold text-[#1C1917]">Artisan Sourdough</h3>
                <p className="mt-1.5 text-sm text-[#57534E]">
                  Smoked paneer &amp; house herb dips pressed crisp to order on sourdough.
                </p>
              </div>
            </article>

            <article className="overflow-hidden rounded-[22px] border border-[#E7E0D6] bg-white shadow-sm">
              <img
                src="/images/mains.jpg"
                alt="Woodfire & Pasta"
                className="h-56 w-full object-cover"
                loading="lazy"
              />
              <div className="p-5">
                <h3 className="font-display text-xl font-semibold text-[#1C1917]">Woodfire &amp; Pasta</h3>
                <p className="mt-1.5 text-sm text-[#57534E]">
                  Hand-stretched 48-hour dough crusts and fresh basil pesto bowls.
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* Visit Us & Hours Strip */}
        <section className="mt-10 grid gap-4 rounded-[24px] border border-[#E7E0D6] bg-white p-6 sm:grid-cols-2 sm:p-8">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F7EFE2] text-[#9A5B13]">
              <MapPin className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-lg font-semibold">Visit Our Cafe</h3>
              <p className="mt-1 text-sm text-[#57534E]">{tenant.address}</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F7EFE2] text-[#9A5B13]">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-lg font-semibold">Opening Hours</h3>
              <p className="mt-1 text-sm text-[#57534E]">{tenant.hours}</p>
            </div>
          </div>
        </section>

        {/* Discreet Staff & Demo Access Drawer */}
        <footer className="mt-12 border-t border-[#E7E0D6] pt-6">
          <details className="rounded-2xl border border-[#E7E0D6] bg-white/70 p-4">
            <summary className="flex cursor-pointer items-center justify-between text-xs font-semibold text-[#57534E]">
              <span className="inline-flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[#9A5B13]" aria-hidden="true" />
                Staff Console &amp; 3-Device Demo Links
              </span>
              <span>Expand</span>
            </summary>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Link
                href="/kitchen"
                className="flex min-h-[46px] items-center justify-between rounded-xl bg-[#141210] px-4 text-sm font-semibold text-[#FAF7F2]"
              >
                <span>Kitchen Pass (/kitchen)</span>
                <span>&rarr;</span>
              </Link>
              <Link
                href="/staff"
                className="flex min-h-[46px] items-center justify-between rounded-xl border border-[#1C1917] bg-[#FAF7F2] px-4 text-sm font-semibold text-[#1C1917]"
              >
                <span>Floor Staff Desk (/staff)</span>
                <span>&rarr;</span>
              </Link>
              <Link
                href="/admin"
                className="flex min-h-[46px] items-center justify-between rounded-xl border border-[#E7E0D6] bg-white px-4 text-sm font-semibold text-[#1C1917]"
              >
                <span>Owner Console (/admin)</span>
                <span>&rarr;</span>
              </Link>
            </div>

            {tables.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {tables.map((t) => (
                  <Link
                    key={t.table_token}
                    href={`/m/${t.table_token}`}
                    className="inline-flex min-h-[42px] items-center rounded-full border border-[#E7E0D6] bg-[#FAF7F2] px-4 text-xs font-semibold text-[#1C1917] hover:border-[#9A5B13]"
                  >
                    {t.table_label}
                  </Link>
                ))}
              </div>
            )}
          </details>
        </footer>
      </main>
    </div>
  );
}
