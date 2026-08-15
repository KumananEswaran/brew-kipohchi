import Image from "next/image";
import Link from "next/link";
import packages from "@/data/packages.json";
import site from "@/data/site.json";
import PackageCard from "@/components/PackageCard";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-6 py-6 sm:px-10">
        <span className="flex items-center gap-2.5">
          <Image src="/brand/jom-icon-white.png" alt="" width={28} height={28} className="h-7 w-7" priority aria-hidden />
          <span className="font-stamp text-xs uppercase tracking-[0.3em] text-milk/90 sm:text-sm">
            {site.brand.wordmark}
          </span>
        </span>
        <Link
          href="/plan"
          className="rounded-full border border-milk/30 px-4 py-2 font-stamp text-xs uppercase tracking-wider text-milk/90 transition-colors hover:border-milk/70 hover:text-milk"
        >
          Plan my trip
        </Link>
      </header>

      <main className="flex flex-1 flex-col">
        {/* Hero */}
        <section className="relative flex min-h-[92vh] flex-col justify-end overflow-hidden bg-espresso px-6 pb-16 pt-32 text-milk sm:px-10 sm:pb-20">
          <HeroMark />
          <Image
            src="/brand/jom-icon-white.png"
            alt=""
            width={720}
            height={720}
            priority
            aria-hidden
            className="pointer-events-none absolute -right-16 bottom-0 z-0 h-[62vh] w-auto max-h-[560px] opacity-[0.14] sm:-right-10"
          />

          <div className="relative z-10 max-w-3xl">
            <span className="font-stamp text-xs uppercase tracking-[0.25em] text-caramel">
              {site.hero.eyebrow}
            </span>
            <h1 className="mt-4 font-display text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-7xl">
              {site.hero.headline}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-milk/75 sm:text-lg">
              {site.hero.body}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                href="/plan"
                className="rounded-full bg-caramel px-6 py-3 font-stamp text-sm font-medium uppercase tracking-wide text-espresso transition-colors hover:bg-caramel/90"
              >
                Plan my trip →
              </Link>
              <a
                href="#menu"
                className="font-stamp text-sm uppercase tracking-wide text-milk/70 underline decoration-milk/30 underline-offset-4 transition-colors hover:text-milk"
              >
                {site.hero.ctaPrimary}
              </a>
            </div>
          </div>
        </section>

        {/* Positioning */}
        <section className="border-b border-ink/10 px-6 py-20 sm:px-10 sm:py-28">
          <div className="mx-auto max-w-3xl text-center">
            <span className="font-stamp text-xs uppercase tracking-[0.25em] text-jade">
              {site.positioning.eyebrow}
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {site.positioning.heading}
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink/70">
              {site.positioning.body}
            </p>
          </div>

          {/* How it works */}
          <div
            id="how"
            className="mx-auto mt-16 grid max-w-4xl gap-8 sm:grid-cols-3 sm:gap-6"
          >
            {site.steps.map((step, i) => (
              <div key={step.title} className="flex flex-col gap-3">
                <span className="font-stamp text-xs text-ink/40">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="font-display text-lg font-bold tracking-tight">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-ink/65">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Menu board */}
        <section
          id="menu"
          className="bg-milk-2/40 px-6 py-20 sm:px-10 sm:py-28"
        >
          <div className="mx-auto max-w-2xl text-center">
            <span className="font-stamp text-xs uppercase tracking-[0.25em] text-jade">
              The Menu
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Order your Ipoh, your strength.
            </h2>
            <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-ink/65">
              Every tier covers the essentials — the difference is how much
              is poured on top, and how it's served.
            </p>
          </div>

          <div className="mx-auto mt-14 grid max-w-5xl gap-6 sm:grid-cols-3 sm:items-center">
            {packages.map((pkg) => (
              <PackageCard key={pkg.id} pkg={pkg} />
            ))}
          </div>
        </section>

        {/* Footer / CTA */}
        <section
          id="order"
          className="bg-espresso px-6 py-20 text-milk sm:px-10 sm:py-24"
        >
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {site.footer.heading}
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-milk/70">
              {site.footer.body}
            </p>
            <Link
              href="/plan"
              className="mt-2 rounded-full bg-caramel px-7 py-3 font-stamp text-sm font-medium uppercase tracking-wide text-espresso transition-colors hover:bg-caramel/90"
            >
              {site.footer.cta}
            </Link>
          </div>
        </section>
      </main>

      <footer className="flex flex-col items-center gap-1 bg-espresso px-6 pb-8 text-center font-stamp text-[11px] uppercase tracking-wider text-milk/40 sm:px-10">
        <span>
          {site.brand.name} · {site.footer.location}
        </span>
        <span>{site.brand.established}</span>
      </footer>
    </div>
  );
}

function HeroMark() {
  return (
    <svg
      viewBox="0 0 800 500"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full opacity-90"
    >
      {/* limestone hill skyline */}
      <path
        d="M0 360 L60 320 L110 350 L170 280 L230 340 L300 300 L360 345 L430 260 L500 335 L560 300 L630 350 L700 310 L760 345 L800 320 L800 500 L0 500 Z"
        fill="#163f31"
      />
    </svg>
  );
}
