import { NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";

/* =========================
   CONFIG (env variables)
   ========================= */
const YT_KEY = process.env.YOUTUBE_API_KEY!;
const OPENAI_KEY = process.env.OPENAI_API_KEY || "";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const BASE = "https://www.googleapis.com/youtube/v3";

/* =========================
   SUPABASE (server-side admin)
   ========================= */
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

/* =========================
   Helpers
   ========================= */
function chunk<T>(arr: T[], n: number) {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

function parseISODuration(iso: string) {
  const m = iso?.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  const hh = parseInt(m?.[1] || "0", 10);
  const mm = parseInt(m?.[2] || "0", 10);
  const ss = parseInt(m?.[3] || "0", 10);
  const seconds = hh * 3600 + mm * 60 + ss;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return { seconds, formatted: `${pad(hh)}:${pad(mm)}:${pad(ss)}` };
}

/** Resolve a YouTube channelId from URL/handle, with graceful fallbacks. */
async function resolveChannelId(channelUrl: string): Promise<string | null> {
  try {
    // Direct /channel/UCxxxxx
    const uc = channelUrl.match(/\/channel\/(UC[0-9A-Za-z_-]{22})/);
    if (uc) return uc[1];

    // @handle (preferred)
    const handle = channelUrl.match(/@([A-Za-z0-9._-]+)/)?.[1];
    if (handle) {
      // forHandle is supported on channels.list
      const r = await fetch(
        `${BASE}/channels?part=id&forHandle=${encodeURIComponent(handle)}&key=${YT_KEY}`
      );
      const j = await r.json();
      if (j?.items?.[0]?.id) return j.items[0].id;

      // Fallback: search channel by handle text
      const s = await fetch(
        `${BASE}/search?part=snippet&type=channel&maxResults=1&q=${encodeURIComponent(
          handle
        )}&key=${YT_KEY}`
      );
      const sj = await s.json();
      const id = sj?.items?.[0]?.snippet?.channelId;
      if (id) return id;
    }

    // Last resort: search by the whole URL string
    const s2 = await fetch(
      `${BASE}/search?part=snippet&type=channel&maxResults=1&q=${encodeURIComponent(
        channelUrl
      )}&key=${YT_KEY}`
    );
    const sj2 = await s2.json();
    return sj2?.items?.[0]?.snippet?.channelId || null;
  } catch {
    return null;
  }
}

/** Build a readable "Course → Subject → Chapter" string for smarter AI prompts. */
async function buildHierarchyContext(body: any) {
  const lookups = [
    ["courses", body.course_id, "course_name"],
    ["levels", body.level_id, "level_name"],
    ["groups", body.group_id, "group_name"],
    ["papers", body.paper_id, "paper_name"],
    ["subjects", body.subject_id, "subject_name"],
    ["chapters", body.chapter_id, "chapter_name"],
  ] as const;

  const promises = lookups.map(async ([table, id, field]) => {
    if (!id) return null;
    const { data } = await supabase.from(table).select(field).eq("id", id).single();
    return (data as Record<string, any>)?.[field] ?? null;
  });

  const parts = (await Promise.all(promises)).filter(Boolean);
  const readable = parts.join(" → ");
  console.log("📚 Full Hierarchy Context for AI:", readable);
  return readable || "General syllabus context";
}

/** AI expansion with course-aware context (works for CA, CMA, CBSE, etc.) */
async function expandQueries(
  topic: string,
  context: string,
  courseName?: string,
  levelName?: string
): Promise<string[]> {
  if (!OPENAI_KEY) return [topic];

  const client = new OpenAI({ apiKey: OPENAI_KEY });

  const courseContext = courseName ? `Course: ${courseName}` : "";
  const levelContext = levelName ? `Group/Level: ${levelName}` : "";
  const fullContext = [courseContext, levelContext, context]
    .filter(Boolean)
    .join(" | ");

  // ✨ Course-aware dynamic prompt
  const prompt = `
You are assisting a teacher preparing educational YouTube searches.
Topic: "${topic}"
Academic Context: "${fullContext}"

Generate 8 short keyword variations (3–5 words each) that teachers might use in YouTube titles.
• Adapt to the specific course automatically (e.g. CA, CMA, CS, CBSE, etc.).
• Include syllabus-relevant abbreviations or terms when applicable.
• Keep keywords concise and practical for search.
Return ONLY a valid JSON array of strings.
Example: ["CA Inter AS 2 Valuation", "ICAI Accounting Standard 2", "CMA Inter AS 2 Revision", "CBSE Class 12 Economics Demand", "Business Studies Chapter 5 Notes"].
  `;

  try {
    const res = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
    });

    let text = res.choices[0].message.content?.trim() || "[]";
    text = text.replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [topic];
  } catch (err) {
    console.error("[AI] expandQueries error:", err);
    return [topic];
  }
}


/** Shorts & age filtering (server-side). */
function applyServerFilters(
  items: any[],
  {
    filterShorts,
    maxAgeYears,
  }: { filterShorts: boolean; maxAgeYears: number | null }
) {
  const now = Date.now();
  return items.filter((v) => {
    if (filterShorts) {
      const title = (v.title || "").toLowerCase();
      if (title.includes("#shorts") || title.includes("shorts/")) return false;
      if (typeof v.durationSeconds === "number" && v.durationSeconds > 0 && v.durationSeconds <= 90)
        return false;
    }
    if (maxAgeYears && v.publishedAt) {
      const age =
        (now - new Date(v.publishedAt).getTime()) / (1000 * 60 * 60 * 24 * 365);
      if (age >= maxAgeYears) return false;
    }
    return true;
  });
}

/** Weighted engagement score (views + likes). */
function scoreVideo(v: any) {
  const views = Number(v.viewCount || 0);
  const likes = Number(v.likeCount || 0);
  return views + likes * 5;
}

/* =========================
   Main handler
   ========================= */
export async function POST(req: Request) {
  try {
    if (!YT_KEY) {
      return NextResponse.json({ error: "Missing YOUTUBE_API_KEY" }, { status: 500 });
    }

    const url = new URL(req.url);
    const smart = url.searchParams.get("smart") === "true";
    const admin = url.searchParams.get("admin") === "true";
    const filterShorts = url.searchParams.get("filterShorts") !== "false"; // default true
    const maxAgeYearsParam = url.searchParams.get("maxAgeYears");
    const maxAgeYears = maxAgeYearsParam ? Number(maxAgeYearsParam) : 4;

   const body = await req.json();

// ✅ Normalize naming conventions (handles camelCase or snake_case)
const channelUrl = body.channelUrl || body.channel_url || null;
const chapterName = body.chapterName || body.chapter_name || null;

// ✅ Extract hierarchy IDs (if passed)
let { course_id, level_id, group_id, paper_id, subject_id, chapter_id } = body || {};

 
    // 🧭 Auto-heal hierarchy if only chapter_id is provided
let _course_id = course_id;
let _level_id = level_id;
let _group_id = group_id;
let _paper_id = paper_id;
let _subject_id = subject_id;
let _chapter_id = chapter_id;

if (_chapter_id && !_subject_id) {
  const { data: ch, error } = await supabase
    .from("chapters")
    .select(`
      subject_id,
      subjects (
        paper_id,
        papers (
          group_id,
          groups (
            level_id,
            levels(course_id)
          )
        )
      )
    `)
    .eq("id", _chapter_id)
    .single();

  if (!error && ch) {
    const subj = Array.isArray(ch.subjects) ? ch.subjects[0] : ch.subjects;
    const pap = Array.isArray(subj?.papers) ? subj.papers[0] : subj?.papers;
    const grp = Array.isArray(pap?.groups) ? pap.groups[0] : pap?.groups;
    const lvl = Array.isArray(grp?.levels) ? grp.levels[0] : grp?.levels;
    _subject_id = ch.subject_id;
    _paper_id = subj?.paper_id;
    _group_id = pap?.group_id;
    _level_id = grp?.level_id;
    _course_id = lvl?.course_id;

    console.log("🧩 Auto-filled hierarchy from chapter:", {
      _course_id,
      _level_id,
      _group_id,
      _paper_id,
      _subject_id,
    });
  }
}
// 🧠 Rebuild full hierarchy context (includes course, group, paper, subject, chapter names)
const context = await buildHierarchyContext({
  course_id: _course_id,
  level_id: _level_id,
  group_id: _group_id,
  paper_id: _paper_id,
  subject_id: _subject_id,
  chapter_id: _chapter_id,
});
console.log("📚 Hierarchy Context for AI:", context);



    // --- 1) Playlist path (fast pass) ---
    const playlistId = channelUrl?.match(/[?&]list=([^&]+)/)?.[1];
    if (playlistId) {
      const r = await fetch(
        `${BASE}/playlistItems?part=snippet,contentDetails&maxResults=50&playlistId=${playlistId}&key=${YT_KEY}`
      );
      const j = await r.json();
      if (!r.ok) {
        return NextResponse.json(
          { error: j?.error?.message || "YouTube playlist fetch failed" },
          { status: 500 }
        );
      }

      const ids = (j.items || [])
        .map((it: any) => it?.contentDetails?.videoId)
        .filter(Boolean);

      // Enrich playlist videos with stats/duration
      let enriched: any[] = [];
      for (const set of chunk(ids, 50)) {
        const r2 = await fetch(
          `${BASE}/videos?part=snippet,contentDetails,statistics&id=${set.join(",")}&key=${YT_KEY}`
        );
        const j2 = await r2.json();
        const items = (j2.items || []).map((v: any) => {
          const { seconds, formatted } = parseISODuration(v?.contentDetails?.duration || "PT0S");
          return {
            title: v?.snippet?.title || "",
            videoId: v?.id,
            url: `https://www.youtube.com/watch?v=${v?.id}`,
            thumbnail:
              v?.snippet?.thumbnails?.medium?.url ||
              v?.snippet?.thumbnails?.default?.url ||
              "",
            publishedAt: v?.snippet?.publishedAt,
            channelTitle: v?.snippet?.channelTitle,
            duration: formatted,
            durationSeconds: seconds,
            viewCount: Number(v?.statistics?.viewCount || 0),
            likeCount: Number(v?.statistics?.likeCount || 0),
          };
        });
        enriched = enriched.concat(items);
      }

      // Apply filters unless admin override
      const filtered = admin
        ? enriched
        : applyServerFilters(enriched, { filterShorts, maxAgeYears });

      // Sort by engagement
      filtered.sort((a, b) => scoreVideo(b) - scoreVideo(a));

      // Log search
      try {
        await supabase.from("search_logs").insert([
          {
            course_id: _course_id,
            level_id: _level_id,
            group_id: _group_id,
            paper_id: _paper_id,
            subject_id: _subject_id,
            chapter_id: _chapter_id,
            channel_url: channelUrl,
            chapter_name: chapterName || null,
            smart_mode: smart,
            total_results: filtered.length,
            mode: "playlist",
            created_at: new Date().toISOString(),
          },
        ]);
      } catch {
        /* ignore logging errors */
      }

      return NextResponse.json({
        mode: "playlist",
        admin,
        filters: { filterShorts, maxAgeYears },
        hierarchy: { 
          course_id: _course_id,
          level_id: _level_id,
          group_id: _group_id,
          paper_id: _paper_id,
          subject_id: _subject_id,
          chapter_id: _chapter_id,
        },
        count: filtered.length,
        videos: filtered,
      });
    }

    // --- 2) Normal search path ---
    if (!chapterName && !channelUrl) {
      return NextResponse.json(
        { error: "Provide at least a chapterName or a channelUrl" },
        { status: 400 }
      );
    }

    // Resolve channel if provided
    const channelId = channelUrl ? await resolveChannelId(channelUrl) : null;

    // Expand terms (AI) or use raw chapterName
    const terms = smart ? (await expandQueries(chapterName || "", context)).slice(0, 3) : [chapterName || ""];
    const collected: any[] = [];

    for (const q of terms) {
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    maxResults: "5",
    q,
    key: YT_KEY,
  });
  if (channelId) params.set("channelId", channelId);

  console.log("🔎 Searching YouTube for:", q);
  const s = await fetch(`${BASE}/search?${params.toString()}`);
  const sj = await s.json();

  // 🧩 Debug logs
  console.log("🧠 YouTube search URL:", `${BASE}/search?${params.toString()}`);
  console.log("📦 YouTube raw response for", q, "→", JSON.stringify(sj, null, 2));

  const ids: string[] =
    (sj.items || []).map((it: any) => it?.id?.videoId).filter(Boolean) || [];
  console.log("🎬 Found", ids.length, "videos for term:", q);

  if (!ids.length) continue;

      for (const set of chunk(ids, 50)) {
        const r2 = await fetch(
          `${BASE}/videos?part=snippet,contentDetails,statistics&id=${set.join(",")}&key=${YT_KEY}`
        );
        const j2 = await r2.json();
        for (const v of j2.items || []) {
          const { seconds, formatted } = parseISODuration(v?.contentDetails?.duration || "PT0S");
          collected.push({
            title: v?.snippet?.title || "",
            videoId: v?.id,
            url: `https://www.youtube.com/watch?v=${v?.id}`,
            thumbnail:
              v?.snippet?.thumbnails?.medium?.url ||
              v?.snippet?.thumbnails?.default?.url ||
              "",
            publishedAt: v?.snippet?.publishedAt,
            channelTitle: v?.snippet?.channelTitle,
            duration: formatted,
            durationSeconds: seconds,
            viewCount: Number(v?.statistics?.viewCount || 0),
            likeCount: Number(v?.statistics?.likeCount || 0),
          });
        }
      }
    }

    // De-duplicate by videoId
    const map = new Map<string, any>();
    for (const v of collected) {
      if (!v.videoId) continue;
      if (!map.has(v.videoId)) map.set(v.videoId, v);
    }
    let videos = Array.from(map.values());

    // Apply filters unless admin = true
    videos = admin ? videos : applyServerFilters(videos, { filterShorts, maxAgeYears });

    // Sort by engagement score (views + likes*5)
    videos.sort((a, b) => scoreVideo(b) - scoreVideo(a));

    // Log search
    try {
      await supabase.from("search_logs").insert([
        {
          course_id,
          level_id,
          group_id,
          paper_id,
          subject_id,
          chapter_id,
          channel_url: channelUrl,
          chapter_name: chapterName || null,
          smart_mode: smart,
          total_results: videos.length,
          mode: "search",
          created_at: new Date().toISOString(),
        },
      ]);
    } catch {
      /* ignore logging errors */
    }
    /* -------------------- 🧠 LOG SEARCH DETAILS -------------------- */
try {
  const startTime = Date.now();

  const avgViews = Math.round(
    videos.reduce((a, v) => a + (v.viewCount || 0), 0) / (videos.length || 1)
  );
  const avgDuration = Math.round(
    videos.reduce((a, v) => a + (v.durationSeconds || 0), 0) / (videos.length || 1)
  );

  const topChannels = Object.entries(
  videos.reduce((acc, v) => {
    acc[v.channelTitle] = (acc[v.channelTitle] || 0) + 1;
    return acc;
  }, {} as Record<string, number>)
)
  .map(([channel, videosCount]) => ({
    channel,
    videos: Number(videosCount),
  }))
  .sort((a, b) => a.videos < b.videos ? 1 : -1)
  .slice(0, 5);


  const ip_address = req.headers.get("x-forwarded-for") || "local";
  const user_agent = req.headers.get("user-agent") || "unknown";

  const logData = {
    course_id: _course_id || null,
    level_id: _level_id || null,
    group_id: _group_id || null,
    paper_id: _paper_id || null,
    subject_id: _subject_id || null,
    chapter_id: _chapter_id || null,
    ai_context: body.ai_context || context,
    chapter_name: chapterName,
    channel_url: channelUrl,
    ai_keywords: JSON.stringify(terms?.length ? terms : [chapterName]),
    hierarchy_context: context,
    smart_mode: smart,
    total_results: videos.length,
    avg_views: avgViews,
    avg_duration: avgDuration,
    top_channels: JSON.stringify(topChannels),
    search_time_ms: Date.now() - startTime,
    user_id: null,
    ip_address,
    user_agent,
    mode: playlistId ? "playlist" : "search",
    created_at: new Date().toISOString(),
  };

  const { error: logError } = await supabase.from("search_logs").insert([logData]);
  if (logError) console.error("⚠️ Log insert error:", logError);
  else console.log("🧾 Search log inserted successfully");
} catch (logErr) {
  console.error("⚠️ Failed to insert search log:", logErr);
}

    return NextResponse.json({
      mode: smart ? "smart" : "fast",
      admin,
      filters: { filterShorts, maxAgeYears },
      hierarchy: { 
       course_id: _course_id,
       level_id: _level_id,
       group_id: _group_id,
       paper_id: _paper_id,
       subject_id: _subject_id,
       chapter_id: _chapter_id 
      },

      queryTermsUsed: terms,
      channelResolved: channelId,
      count: videos.length,
      videos,
    });
  } catch (err: any) {
    console.error("❌ API Error:", err);
    return NextResponse.json({ error: err?.message || "Internal error" }, { status: 500 });
  }
}
