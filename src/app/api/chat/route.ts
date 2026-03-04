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
    // Load context
    const [{ data: profile }, { data: latestMeasurement }, { data: fitnessProgram }, { data: todayFood }, { data: chatHistory }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase.from("measurements").select("*").eq("user_id", user.id).order("date", { ascending: false }).limit(1).single(),
      supabase.from("fitness_programs").select("*").eq("user_id", user.id).limit(1).single(),
      supabase.from("food_entries").select("*").eq("user_id", user.id).eq("date", today),
      supabase.from("chat_messages").select("*").eq("user_id", user.id).eq("date", today).order("created_at", { ascending: true }).limit(30),
    ]);

    const systemPrompt = buildSystemPrompt({
      profile,
      latestMeasurement,
      fitnessProgram,
      todayFoodEntries: todayFood || [],
    });

    // Build conversation history for Gemini
    const contents: Array<{ role: "user" | "model"; parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> }> = [];

    for (const msg of chatHistory || []) {
      contents.push({
        role: msg.role === "user" ? "user" : "model",
        parts: [{ text: msg.content }],
      });
    }

    // Add current message with optional image
    const currentParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
    if (image) {
      currentParts.push({ inlineData: { mimeType: "image/jpeg", data: image } });

      // If image provided, first get structured food detection
      // then let Gemini also produce a natural language response
      try {
        const detection = await detectFoodFromImage(image, "image/jpeg");
        if (detection.detected && detection.items.length > 0) {
          // Prepend detection context so Gemini knows what was found
          const detectionContext = `[Image analysis detected: ${detection.items.map(i => `${i.food_name} (${i.calories} cal, ${i.protein_g}g P, ${i.carbs_g}g C, ${i.fat_g}g F, ${i.fiber_g}g fiber)`).join(", ")}]`;
          const userText = message
            ? `${detectionContext}\n\nUser says: ${message}\n\nLog these food items to my tracker. Use the detected values. If the user's message changes anything about the items, adjust accordingly.`
            : `${detectionContext}\n\nLog these food items to my tracker. Use the detected values.`;
          currentParts.push({ text: userText });
        } else {
          currentParts.push({ text: message || "I sent a photo of my food. What do you see? Can you log it?" });
        }
      } catch {
        // If structured detection fails, fall back to letting Gemini handle it conversationally
        currentParts.push({ text: message || "I sent a photo of my food. What do you see? Can you estimate the nutrition and log it?" });
      }
    } else {
      currentParts.push({ text: message });
    }
    contents.push({ role: "user", parts: currentParts });

    // Call Gemini
    const client = getGeminiClient();
    const response = await client.models.generateContent({
      model: GEMINI_MODEL,
      contents,
      config: {
        systemInstruction: systemPrompt,
      },
    });

    let assistantContent = response.text || "Sorry, I couldn't generate a response. Please try again.";

    // Process action blocks from the response
    let foodEntryIds: string[] = [];

    // Handle FOOD_LOG actions
    const foodLogMatch = assistantContent.match(/\[FOOD_LOG\]([\s\S]*?)\[\/FOOD_LOG\]/);
    if (foodLogMatch) {
      try {
        const foodData = JSON.parse(foodLogMatch[1]);
        if (foodData.items && Array.isArray(foodData.items)) {
          const insertPromises = foodData.items.map((item: {
            food_name: string;
            calories?: number;
            protein_g?: number;
            carbs_g?: number;
            fat_g?: number;
            fiber_g?: number;
            meal_type?: string;
            micronutrients?: Record<string, number>;
          }) =>
            supabase
              .from("food_entries")
              .insert({
                user_id: user.id,
                date: today,
                food_name: item.food_name,
                calories: item.calories || 0,
                protein_g: item.protein_g || 0,
                carbs_g: item.carbs_g || 0,
                fat_g: item.fat_g || 0,
                fiber_g: item.fiber_g || 0,
                micronutrients: item.micronutrients || {},
                source: "ai",
                meal_type: item.meal_type || "snack",
              })
              .select("id")
              .single()
          );

          const results = await Promise.all(insertPromises);
          foodEntryIds = results.filter((r) => r.data).map((r) => r.data!.id);
        }
      } catch {
        // JSON parse failed, skip logging
      }
      // Remove the action block from the displayed message
      assistantContent = assistantContent.replace(/\[FOOD_LOG\][\s\S]*?\[\/FOOD_LOG\]/, "").trim();
    }

    // Handle FOOD_UPDATE actions
    const foodUpdateMatch = assistantContent.match(/\[FOOD_UPDATE\]([\s\S]*?)\[\/FOOD_UPDATE\]/);
    if (foodUpdateMatch) {
      try {
        const updateData = JSON.parse(foodUpdateMatch[1]);
        const entries = todayFood || [];

        if (updateData.action === "delete" && updateData.food_name) {
          const target = entries.find((e) =>
            e.food_name.toLowerCase().includes(updateData.food_name.toLowerCase())
          );
          if (target) {
            await supabase.from("food_entries").delete().eq("id", target.id);
          }
        } else if (updateData.action === "edit" && updateData.food_name && updateData.updates) {
          const target = entries.find((e) =>
            e.food_name.toLowerCase().includes(updateData.food_name.toLowerCase())
          );
          if (target) {
            await supabase.from("food_entries").update(updateData.updates).eq("id", target.id);
          }
        }
      } catch {
        // JSON parse failed, skip
      }
      assistantContent = assistantContent.replace(/\[FOOD_UPDATE\][\s\S]*?\[\/FOOD_UPDATE\]/, "").trim();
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
