import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";
import OpenAI from "openai";
import { getHierarchyByChapter } from "@/lib/getHierarchy";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// 1️⃣ Fetch hierarchy
async function getHierarchy(conceptId: string) {
  const chain = [];
  let currentId = conceptId;

  while (currentId) {
    const { data: node } = await supabase
      .from("chapter_tree")
      .select("id, title, node_type, parent_id")
      .eq("id", currentId)
      .single();

    if (!node) break;

    chain.push(node);
    currentId = node.parent_id;
  }

  return chain.reverse();
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { conceptId, chapterId } = body;

    // Load concept
    const { data: concept } = await supabase
      .from("chapter_tree")
      .select("title, summary, short_explanation, node_type")
      .eq("id", conceptId)
      .single();

    if (!concept) {
      return NextResponse.json({ error: "Concept not found" }, { status: 404 });
    }

    // Load hierarchy
    const hierarchy = await getHierarchy(conceptId);
    const academicHierarchy = chapterId
      ? await getHierarchyByChapter(chapterId)
      : null;

    const hierarchyText = hierarchy
      .map((n) => `${n.node_type.toUpperCase()}: ${n.title}`)
      .join("\n");

    // Build prompt
    const courseName = academicHierarchy?.course?.name || "the selected course";
    const levelName = academicHierarchy?.level?.name || "the selected level";
    const subjectName = academicHierarchy?.subject?.name || academicHierarchy?.paper?.name || "the selected subject";
    const academicContext = [
      `Course/Curriculum: ${courseName}`,
      `Level/Grade: ${levelName}`,
      academicHierarchy?.group?.name ? `Group/Stream: ${academicHierarchy.group.name}` : null,
      academicHierarchy?.paper?.name ? `Paper/Subject Area: ${academicHierarchy.paper.name}` : null,
      academicHierarchy?.subject?.name ? `Subject: ${academicHierarchy.subject.name}` : null,
      academicHierarchy?.chapter?.name ? `Chapter: ${academicHierarchy.chapter.name}` : null,
    ].filter(Boolean).join("\n");

    const prompt = `
You are an expert teacher for the curriculum below. Create a clear, accurate explanation
appropriate to its learner age, syllabus, terminology, notation, and assessment style.
Do not assume CA or ICAI context unless the course explicitly indicates it.

Academic Context:
${academicContext}

Concept Hierarchy:
${hierarchyText}

Concept Title: ${concept.title}

Short Explanation: ${concept.short_explanation || "none"}
Summary: ${concept.summary || "none"}

Write a detailed explanation that covers:
- concept meaning
- definition
- examples
- intuitive understanding
- application in the selected curriculum and subject context
- relevance to the selected grade/level and its assessments
- connect with Topic/Subtopic context

Use examples and units appropriate to ${courseName}, ${levelName}, and ${subjectName}.
Never mention a different course, board, institute, subject, or grade.

Output ONLY the explanation text.
`;

    // Call OpenAI
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: `You are an expert educator for ${courseName} at ${levelName}.` },
        { role: "user", content: prompt },
      ],
      temperature: 0.4,
    });

    const explanation = completion.choices?.[0]?.message?.content || "";

    return NextResponse.json({ explanation });
  } catch (err) {
    console.error("AI Explanation Error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
