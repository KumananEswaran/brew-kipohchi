"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import PLACES from "@/data/places.json";
import STAYS from "@/data/stays.json";
import {
  updateProgressAction,
  reportIssueAction,
  submitFeedbackAction,
} from "@/app/actions";

type Place = (typeof PLACES)[number];
type Issue = { id: number; description: string; status: string; raised_at: string };
type Booking = {
  id: number;
  accessToken: string;
  customerName: string;
  email: string;
  phone: string | null;
  packageCode: string;
  pax: number;
  tourDate: string;
  nights: number;
  totalPrice: number;
  status: string;
  progress: Record<string, unknown>;
  issues: Issue[];
};

const byId = (id: string): Place | undefined =>
  PLACES.find((p) => p.id === id);
const stayById = (id: string) => STAYS.find((s) => s.id === id);
const RM = (n: number) => "RM" + Math.round(n).toLocaleString();

export default function TripClient({ booking }: { booking: Booking }) {
  const progress = booking.progress as {
    plan?: { days: { slots: string[] }[]; stayId: string; nights: number };
    visited?: Record<string, boolean>;
  };
  const plan = progress.plan;
  const stay = plan ? stayById(plan.stayId) : undefined;

  const [visited, setVisited] = useState<Record<string, boolean>>(
    progress.visited ?? {}
  );
  const [isPending, startTransition] = useTransition();

  function toggleVisited(key: string) {
    const next = { ...visited, [key]: !visited[key] };
    setVisited(next);
    startTransition(() => {
      updateProgressAction(booking.accessToken, { ...progress, visited: next });
    });
  }

  const tourDate = new Date(booking.tourDate);
  const tourDateLabel = Number.isNaN(tourDate.getTime())
    ? null
    : tourDate.toLocaleDateString("en-MY", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });

  return (
    <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-6 py-12 sm:px-10">
      <header className="mb-10 flex items-center justify-between">
        <Link
          href="/"
          className="font-stamp text-xs uppercase tracking-[0.3em] text-ink/70"
        >
          K · IPOH · CHI
        </Link>
        <span className="font-stamp text-[11px] uppercase tracking-wide text-ink/40">
          {booking.status}
        </span>
      </header>

      <span className="font-stamp text-xs uppercase tracking-[0.25em] text-caramel">
        Your trip
      </span>
      <h1 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {booking.customerName}&apos;s Ipoh
      </h1>
      <p className="mt-2 text-sm text-ink/65">
        {booking.packageCode} · {booking.pax}{" "}
        {booking.pax === 1 ? "traveller" : "travellers"}
        {tourDateLabel ? " · " + tourDateLabel : ""} · {booking.nights}{" "}
        {booking.nights === 1 ? "night" : "nights"}
        {stay ? " · " + stay.name : ""}
      </p>

      {plan ? (
        <div className="mt-10 flex flex-col gap-8">
          {plan.days.map((day, di) => (
            <div key={di}>
              <div className="mb-3 font-stamp text-xs uppercase tracking-[0.14em] text-caramel">
                Day {di + 1}
              </div>
              <div className="flex flex-col gap-2">
                {day.slots.map((id, si) => {
                  const place = byId(id);
                  if (!place) return null;
                  const key = di + "-" + si;
                  const done = !!visited[key];
                  return (
                    <button
                      key={key}
                      onClick={() => toggleVisited(key)}
                      className={[
                        "flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors",
                        done
                          ? "border-jade/40 bg-jade/10"
                          : "border-ink/10 bg-milk-2/40 hover:border-ink/25",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px]",
                          done
                            ? "border-jade bg-jade text-milk"
                            : "border-ink/25 text-transparent",
                        ].join(" ")}
                        aria-hidden
                      >
                        ✓
                      </span>
                      <span className="flex-1">
                        <span className="block font-display text-base font-bold tracking-tight">
                          {place.name}
                        </span>
                        <span className="block font-stamp text-[11px] uppercase tracking-wide text-ink/45">
                          {place.hours}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-10 text-sm text-ink/60">
          No itinerary saved against this booking yet.
        </p>
      )}

      <IssueForm token={booking.accessToken} initialIssues={booking.issues} />
      <FeedbackForm token={booking.accessToken} />

      <footer className="mt-16 border-t border-ink/10 pt-6 text-center font-stamp text-[11px] uppercase tracking-wider text-ink/35">
        K-Ipoh-Chi · booking #{booking.id}
      </footer>
    </div>
  );
}

const ISSUE_STATUS_LABEL: Record<string, string> = {
  open: "Needs attention",
  acknowledged: "Being looked at",
  resolved: "Resolved",
};

function IssueForm({
  token,
  initialIssues,
}: {
  token: string;
  initialIssues: Issue[];
}) {
  const [issues, setIssues] = useState(initialIssues);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    "idle"
  );

  async function submit() {
    setStatus("sending");
    try {
      const fresh = await reportIssueAction(token, text);
      setIssues(fresh);
      setText("");
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="mt-12 rounded-xl border border-signal/30 bg-signal/5 p-5">
      <div className="font-stamp text-xs uppercase tracking-[0.14em] text-signal">
        Something wrong?
      </div>
      <p className="mt-2 text-sm text-ink/70">
        Tell us what's happening — this reaches our team directly, not a
        guide's phone. Report as many as you need to, any time.
      </p>

      {issues.length > 0 && (
        <div className="mt-4 flex flex-col gap-2">
          {issues.map((iss) => (
            <div
              key={iss.id}
              className="rounded-lg bg-white/70 px-3 py-2 text-sm"
            >
              <p className="text-ink/85">{iss.description}</p>
              <p className="mt-1 font-stamp text-[10.5px] uppercase tracking-wide text-ink/40">
                {ISSUE_STATUS_LABEL[iss.status] ?? iss.status}
              </p>
            </div>
          ))}
        </div>
      )}

      {status === "sent" && (
        <p className="mt-3 text-sm font-medium text-jade">
          Got it — we're on it. Something else? Just add it below.
        </p>
      )}

      <textarea
        className="mt-3 w-full rounded-lg border border-ink/15 bg-white p-3 text-sm"
        rows={3}
        placeholder="e.g. our guide hasn't shown up at the pickup point"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {status === "error" && (
        <p className="mt-2 text-xs text-signal">
          Couldn't send that — try again.
        </p>
      )}
      <button
        onClick={submit}
        disabled={!text.trim() || status === "sending"}
        className="mt-3 rounded-full bg-signal px-5 py-2 font-stamp text-xs uppercase tracking-wide text-milk disabled:opacity-40"
      >
        {status === "sending" ? "Sending…" : "Report issue"}
      </button>
    </div>
  );
}

function FeedbackForm({ token }: { token: string }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    "idle"
  );

  async function submit() {
    setStatus("sending");
    try {
      await submitFeedbackAction(token, rating, comment);
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="mt-6 rounded-xl border border-ink/10 bg-milk-2/40 p-5">
      <div className="font-stamp text-xs uppercase tracking-[0.14em] text-jade">
        How was it?
      </div>
      {status === "sent" ? (
        <p className="mt-3 text-sm font-medium text-jade">
          Thanks — that's in.
        </p>
      ) : (
        <>
          <div className="mt-3 flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                onClick={() => setRating(n)}
                aria-label={n + " stars"}
                className={[
                  "text-2xl leading-none",
                  n <= rating ? "text-caramel" : "text-ink/20",
                ].join(" ")}
              >
                ★
              </button>
            ))}
          </div>
          <textarea
            className="mt-3 w-full rounded-lg border border-ink/15 bg-white p-3 text-sm"
            rows={2}
            placeholder="Anything to add? (optional)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          {status === "error" && (
            <p className="mt-2 text-xs text-signal">
              Couldn't submit that — try again.
            </p>
          )}
          <button
            onClick={submit}
            disabled={rating === 0 || status === "sending"}
            className="mt-3 rounded-full bg-ink px-5 py-2 font-stamp text-xs uppercase tracking-wide text-milk disabled:opacity-40"
          >
            {status === "sending" ? "Submitting…" : "Submit"}
          </button>
        </>
      )}
    </div>
  );
}
