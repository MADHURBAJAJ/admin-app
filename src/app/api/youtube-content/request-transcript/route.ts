export const runtime = "nodejs";

import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const { youtube_url, content_id } = await req.json();

  if (!youtube_url || !content_id) {
    return NextResponse.json({ success: false, message: "Missing fields" });
  }

  // Send request to your Node service
  const res = await fetch("http://localhost:4000/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ youtube_url }),
  });

  const data = await res.json();

  return NextResponse.json(data);
}
