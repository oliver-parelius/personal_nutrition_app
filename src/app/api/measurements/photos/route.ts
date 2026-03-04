import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const formData = await request.formData();
  const file = formData.get("file") as File;
  const measurementId = formData.get("measurement_id") as string;

  if (!file || !measurementId) {
    return NextResponse.json({ error: "Missing file or measurement_id" }, { status: 400 });
  }

  const ext = file.name.split(".").pop() || "jpg";
  const path = `${user.id}/${measurementId}/${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("measurement-photos")
    .upload(path, file);

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });

  const { data, error } = await supabase
    .from("measurement_photos")
    .insert({
      measurement_id: measurementId,
      photo_path: path,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
