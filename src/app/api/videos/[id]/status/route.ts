import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) =>
          toSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          ),
      },
    }
  );

  const { data: video } = await supabase
    .from("videos")
    .select("id, status, subtitle_words")
    .eq("id", id)
    .single();

  if (!video) {
    return Response.json({ error: "ไม่พบวิดีโอ" }, { status: 404 });
  }

  const { data: clips } = await supabase
    .from("clips")
    .select("*")
    .eq("video_id", id)
    .order("rank");

  return Response.json({
    status: video.status,
    clips: clips ?? [],
    subtitle_words: video.subtitle_words ?? [],
  });
}
