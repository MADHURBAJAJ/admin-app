import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

console.log("📦 [ROUTE INIT] chapter-tree/save loaded");

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: Request) {
  console.log("📩 [POST] chapter-tree/save API hit");

  try {
    const bodyText = await req.text();
    console.log("📥 Raw request body:", bodyText);

    let parsed;
    try {
      parsed = JSON.parse(bodyText);
    } catch (err) {
      console.error("❌ JSON parse error:", err);
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const { chapter_id, tree } = parsed;

    console.log("🔍 Extracted fields:", { chapter_id, tree });

    if (!chapter_id || !tree) {
      console.error("❌ Missing required fields:", { chapter_id, tree });
      return NextResponse.json(
        { error: "Missing chapter_id or tree" },
        { status: 400 }
      );
    }

    console.log("⚙️ Updating chapter:", chapter_id);

    const { data, error } = await supabase
      .from("chapters")
      .update({ chapter_tree: tree })
      .eq("id", chapter_id)
      .select();

    console.log("📤 Supabase update response:", { data, error });

    if (error) {
      console.error("❌ Supabase update error:", {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code,
      });

      return NextResponse.json(
        { error: error.message || "Supabase update error" },
        { status: 500 }
      );
    }

    if (!data || data.length === 0) {
      console.error("⚠️ No rows updated — invalid chapter_id?");
      return NextResponse.json(
        { error: "No rows updated. Invalid chapter_id?" },
        { status: 400 }
      );
    }

    console.log("✅ Tree saved successfully for chapter:", chapter_id);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("💥 UNCAUGHT SERVER ERROR:", err);
    return NextResponse.json(
      { error: err.message || "Failed to save chapter tree" },
      { status: 500 }
    );
  }
}
