import Link from "next/link";

type Package = {
  id: string;
  code: string;
  name: string;
  tagline: string;
  forWhom: string;
  price: number;
  currency: string;
  unit: string;
  highlight: boolean;
  badge: string | null;
  image: string;
  features: string[];
};

export default function PackageCard({ pkg }: { pkg: Package }) {
  const dark = pkg.highlight;

  return (
    <div
      className={[
        "relative flex flex-col rounded-2xl border p-7 sm:p-8",
        dark
          ? "bg-espresso border-espresso text-milk sm:-translate-y-3 shadow-[0_20px_40px_-15px_rgba(43,23,16,0.45)]"
          : "bg-milk-2/70 border-ink/10 text-ink",
      ].join(" ")}
    >
      {pkg.badge && (
        <span className="absolute -top-3 right-6 rotate-[-3deg] rounded-full bg-signal px-3 py-1 font-stamp text-[11px] font-medium uppercase tracking-wider text-milk shadow-sm">
          {pkg.badge}
        </span>
      )}

      <span
        className={[
          "font-stamp text-xs uppercase tracking-[0.2em]",
          dark ? "text-caramel" : "text-jade",
        ].join(" ")}
      >
        {pkg.code}
      </span>

      <h3 className="mt-2 font-display text-3xl font-bold tracking-tight">
        {pkg.name}
      </h3>

      <p
        className={[
          "mt-2 text-sm leading-relaxed",
          dark ? "text-milk/75" : "text-ink/70",
        ].join(" ")}
      >
        {pkg.tagline}
      </p>

      <p
        className={[
          "mt-4 font-stamp text-[11px] uppercase tracking-wider",
          dark ? "text-milk/50" : "text-ink/45",
        ].join(" ")}
      >
        {pkg.forWhom}
      </p>

      <div className="mt-6 flex items-baseline gap-1 font-stamp">
        <span className="text-lg">{pkg.currency}</span>
        <span className="text-4xl font-medium tracking-tight">{pkg.price}</span>
        <span className={dark ? "text-milk/60" : "text-ink/55"}>
          / {pkg.unit}
        </span>
      </div>

      <ul className="mt-7 flex flex-col gap-3 text-sm">
        {pkg.features.map((feature) => (
          <li key={feature} className="flex gap-2.5 leading-relaxed">
            <span
              className={[
                "mt-2 h-1 w-1 shrink-0 rounded-full",
                dark ? "bg-caramel" : "bg-jade",
              ].join(" ")}
              aria-hidden
            />
            <span className={dark ? "text-milk/85" : "text-ink/80"}>
              {feature}
            </span>
          </li>
        ))}
      </ul>

      <Link
        href="/plan"
        className={[
          "mt-8 inline-flex items-center justify-center rounded-full px-5 py-3 font-stamp text-sm font-medium uppercase tracking-wide transition-colors",
          dark
            ? "bg-caramel text-espresso hover:bg-caramel/90"
            : "bg-ink text-milk hover:bg-ink/85",
        ].join(" ")}
      >
        Order {pkg.name}
      </Link>
    </div>
  );
}
