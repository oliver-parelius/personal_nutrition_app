import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase
    .from("fitness_programs")
    .select("*")
    .eq("user_id", user.id)
    .limit(1)
    .single();

  if (error && error.code !== "PGRST116") {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json(data);
}

export async function PUT(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();

  // Try to update existing, if none exists, insert
  const { data: existing } = await supabase
    .from("fitness_programs")
    .select("id")
    .eq("user_id", user.id)
    .limit(1)
    .single();

  let data, error;
  if (existing) {
    ({ data, error } = await supabase
      .from("fitness_programs")
      .update({
        title: body.title,
        content: body.content,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select()
      .single());
  } else {
    ({ data, error } = await supabase
      .from("fitness_programs")
      .insert({
        user_id: user.id,
        title: body.title || "My Program",
        content: body.content || "",
      })
      .select()
      .single());
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
