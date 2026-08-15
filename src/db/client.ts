import "server-only";
import { neon } from "@neondatabase/serverless";

// Narrow, hand-written SQL — no ORM, no shared schema file with admin-panel.
// kipohchi only ever needs a handful of fixed operations against Neon
// (write a booking, read/update one by its access token, log an issue).
// admin-panel owns the full Drizzle schema for its heavier querying.

function sql() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set — check .env.local");
  }
  return neon(process.env.DATABASE_URL);
}

export type NewBooking = {
  customerName: string;
  email: string;
  phone?: string | null;
  packageCode: string; // "KOPI-O" | "KOPI-C" | "KOPI TARIK"
  pax: number;
  tourDate: string; // ISO date
  nights: number;
  totalPrice: number;
  // Full plan snapshot (itinerary days, stay, add-ons, angle) plus empty
  // visited/bucket-tick maps — this is the only place the itinerary itself
  // gets persisted, so it survives the customer coming back later.
  progress: Record<string, unknown>;
};

export async function createBooking(input: NewBooking) {
  const db = sql();
  const rows = await db`
    insert into bookings
      (customer_name, email, phone, package_code, pax, tour_date, nights, total_price, progress)
    values
      (${input.customerName}, ${input.email}, ${input.phone ?? null}, ${input.packageCode},
       ${input.pax}, ${input.tourDate}, ${input.nights}, ${input.totalPrice}, ${JSON.stringify(input.progress)}::jsonb)
    returning id, access_token, customer_name, email, package_code, tour_date, total_price
  `;
  return rows[0] as {
    id: number;
    access_token: string;
    customer_name: string;
    email: string;
    package_code: string;
    tour_date: string;
    total_price: number;
  };
}

export async function getBookingByToken(token: string) {
  const db = sql();
  const rows = await db`
    select id, access_token, customer_name, email, phone, package_code, pax,
           tour_date, nights, total_price, status, progress, created_at
    from bookings
    where access_token = ${token}
    limit 1
  `;
  return (rows[0] as
    | {
        id: number;
        access_token: string;
        customer_name: string;
        email: string;
        phone: string | null;
        package_code: string;
        pax: number;
        tour_date: string;
        nights: number;
        total_price: number;
        status: string;
        progress: Record<string, unknown>;
        created_at: string;
      }
    | undefined) ?? null;
}

export async function updateBookingProgress(token: string, progress: Record<string, unknown>) {
  const db = sql();
  await db`
    update bookings set progress = ${JSON.stringify(progress)}::jsonb
    where access_token = ${token}
  `;
}

export async function reportIssue(token: string, description: string) {
  const db = sql();
  const rows = await db`select id from bookings where access_token = ${token} limit 1`;
  const booking = rows[0] as { id: number } | undefined;
  if (!booking) throw new Error("Booking not found");
  await db`
    insert into issues (booking_id, raised_by, description)
    values (${booking.id}, 'customer', ${description})
  `;
}

export async function getIssuesForToken(token: string) {
  const db = sql();
  const rows = await db`
    select i.id, i.description, i.status, i.raised_at
    from issues i
    join bookings b on b.id = i.booking_id
    where b.access_token = ${token}
    order by i.raised_at desc
  `;
  return rows as { id: number; description: string; status: string; raised_at: string }[];
}

export async function submitFeedback(token: string, rating: number, comment: string | null) {
  const db = sql();
  const rows = await db`select id from bookings where access_token = ${token} limit 1`;
  const booking = rows[0] as { id: number } | undefined;
  if (!booking) throw new Error("Booking not found");
  await db`
    insert into feedback (booking_id, rating, comment)
    values (${booking.id}, ${rating}, ${comment})
    on conflict (booking_id) do update set rating = excluded.rating, comment = excluded.comment, submitted_at = now()
  `;
}
