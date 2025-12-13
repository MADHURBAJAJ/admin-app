import { NextRequest, NextResponse } from "next/server";
import { getPypHierarchy } from "@/lib/pypHierarchy";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;

  const courseId = searchParams.get("course_id");
  const levelId = searchParams.get("level_id");
  const groupId = searchParams.get("group_id");
  const paperId = searchParams.get("paper_id");

  if (!courseId) {
    return NextResponse.json(
      { error: "Missing course_id" },
      { status: 400 }
    );
  }

  const data = await getPypHierarchy({
    courseId,
    levelId,
    groupId,
    paperId,
  });
  console.log("🔵 API RETURN:", JSON.stringify(data, null, 2));


  return NextResponse.json(data);
}
