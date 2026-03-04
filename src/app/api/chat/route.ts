import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { getGeminiClient, GEMINI_MODEL } from "@/lib/gemini/client";
import { buildSystemPrompt } from "@/lib/gemini/prompts";
import { detectFoodFromImage } from "@/lib/gemini/food-detection";
import { format } from "date-fns";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { message, image } = await request.json();
  const today = format(new Date(), "yyyy-MM-dd");

  // Save user message
  await supabase.from("chat_messages").insert({
    user_id: user.id,
    date: today,
    role: "user",
    content: message || "[Photo]",
    image_paths: image ? ["inline"] : [],
  });

  try {
    // If image is provided, try food detection first
    let foodEntryIds: string[] = [];
    let assistantContent: string;

    if (image) {
      const detection = await detectFoodFromImage(image);

      if (detection.detected && detection.items.length > 0) {
        // Log detected food items
        const insertPromises = detection.items.map((item) =>
          supabase
            .from("food_entries")
            .insert({
              user_id: user.id,
              date: today,
              food_name: item.food_name,
              calories: item.calories,
              protein_g: item.protein_g,
              carbs_g: item.carbs_g,
              fat_g: item.fat_g,
              fiber_g: item.fiber_g,
              micronutrients: item.micronutrients,
              source: "ai",
              meal_type: item.meal_type,
            })
            .select("id")
            .single()
        );

        const results = await Promise.all(insertPromises);
        foodEntryIds = results
          .filter((r) => r.data)
          .map((r) => r.data!.id);

        // Build summary
        const itemsSummary = detection.items
          .map((item) => `• **${item.food_name}**: ${item.calories} cal, ${item.protein_g}g P, ${item.carbs_g}g C, ${item.fat_g}g F`)
          .join("\n");

        const totalCal = detection.items.reduce((s, i) => s + i.calories, 0);
        assistantContent = `${detection.description}\n\nI detected and logged:\n${itemsSummary}\n\n**Total: ${totalCal} calories**\n\nCheck your dashboard to see the updated totals!`;
      } else {
        assistantContent = "I couldn't clearly identify any food in that image. Could you try taking another photo with better lighting, or describe what you're eating?";
      }
    } else {
      // Regular chat — use Gemini with context
      const [{ data: profile }, { data: latestMeasurement }, { data: fitnessProgram }, { data: todayFood }, { data: chatHistory }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).single(),
        supabase.from("measurements").select("*").eq("user_id", user.id).order("date", { ascending: false }).limit(1).single(),
        supabase.from("fitness_programs").select("*").eq("user_id", user.id).limit(1).single(),
        supabase.from("food_entries").select("*").eq("user_id", user.id).eq("date", today),
        supabase.from("chat_messages").select("*").eq("user_id", user.id).eq("date", today).order("created_at", { ascending: true }).limit(20),
      ]);

      const systemPrompt = buildSystemPrompt({
        profile,
        latestMeasurement,
        fitnessProgram,
        todayFoodEntries: todayFood || [],
      });

      // Build conversation history
      const contents = (chatHistory || []).map((msg) => ({
        role: msg.role === "user" ? ("user" as const) : ("model" as const),
        parts: [{ text: msg.content }],
      }));

      // Add current message
      contents.push({
        role: "user" as const,
        parts: [{ text: message }],
      });

      const client = getGeminiClient();
      const response = await client.models.generateContent({
        model: GEMINI_MODEL,
        contents,
        config: {
          systemInstruction: systemPrompt,
        },
      });

      assistantContent = response.text || "Sorry, I couldn't generate a response. Please try again.";
    }

    // Save assistant message
    await supabase.from("chat_messages").insert({
      user_id: user.id,
      date: today,
      role: "assistant",
      content: assistantContent,
      food_entry_ids: foodEntryIds,
    });

    return NextResponse.json({ content: assistantContent, food_entry_ids: foodEntryIds });
  } catch (error) {
    console.error("Chat API error:", error);

    const errorMessage = "Sorry, I encountered an error. Please try again.";
    await supabase.from("chat_messages").insert({
      user_id: user.id,
      date: today,
      role: "assistant",
      content: errorMessage,
    });

    return NextResponse.json({ content: errorMessage }, { status: 500 });
  }
}
