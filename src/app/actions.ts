"use server";

import {
  createBooking,
  getBookingByToken,
  updateBookingProgress,
  reportIssue,
  getIssuesForToken,
  submitFeedback,
  type NewBooking,
} from "@/db/client";

export async function createBookingAction(input: NewBooking) {
  const booking = await createBooking(input);
  return {
    id: booking.id,
    accessToken: booking.access_token,
    customerName: booking.customer_name,
    email: booking.email,
    packageCode: booking.package_code,
    tourDate: booking.tour_date,
    totalPrice: booking.total_price,
  };
}

export async function getTripAction(token: string) {
  const booking = await getBookingByToken(token);
  if (!booking) return null;
  const issues = await getIssuesForToken(token);
  return {
    id: booking.id,
    accessToken: booking.access_token,
    customerName: booking.customer_name,
    email: booking.email,
    phone: booking.phone,
    packageCode: booking.package_code,
    pax: booking.pax,
    tourDate: booking.tour_date,
    nights: booking.nights,
    totalPrice: booking.total_price,
    status: booking.status,
    progress: booking.progress,
    issues,
  };
}

export async function updateProgressAction(token: string, progress: Record<string, unknown>) {
  await updateBookingProgress(token, progress);
}

export async function reportIssueAction(token: string, description: string) {
  if (!description.trim()) throw new Error("Describe the issue first.");
  await reportIssue(token, description.trim());
  return getIssuesForToken(token);
}

export async function submitFeedbackAction(token: string, rating: number, comment: string) {
  if (rating < 1 || rating > 5) throw new Error("Rating must be 1-5.");
  await submitFeedback(token, rating, comment.trim() || null);
}
