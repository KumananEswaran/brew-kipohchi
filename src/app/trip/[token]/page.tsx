import Link from "next/link";
import { getTripAction } from "@/app/actions";
import TripClient from "@/components/trip/TripClient";

export default async function TripPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const booking = await getTripAction(token);

  if (!booking) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
        <span className="font-stamp text-xs uppercase tracking-[0.25em] text-signal">
          Link not recognised
        </span>
        <h1 className="font-display text-2xl font-bold tracking-tight">
          We couldn&apos;t find a trip for this link.
        </h1>
        <p className="text-sm text-ink/65">
          Check you copied the whole link from your confirmation, or it may
          belong to a different booking.
        </p>
        <Link
          href="/"
          className="mt-2 rounded-full bg-ink px-5 py-2.5 font-stamp text-xs uppercase tracking-wide text-milk"
        >
          Back to the homepage
        </Link>
      </div>
    );
  }

  return <TripClient booking={booking} />;
}
