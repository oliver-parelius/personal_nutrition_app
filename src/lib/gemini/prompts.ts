import { Profile, Measurement, FoodEntry, FitnessProgram } from "@/lib/types/database";
import { format } from "date-fns";

interface PromptContext {
  profile: Profile | null;
  latestMeasurement: Measurement | null;
  fitnessProgram: FitnessProgram | null;
  todayFoodEntries: FoodEntry[];
}

export function buildSystemPrompt(ctx: PromptContext): string {
  const now = new Date();
  const todayStr = format(now, "EEEE, MMMM d, yyyy");

  const parts: string[] = [
    `You are a personal nutrition assistant. Today is ${todayStr}.`,

    `RESPONSE RULES:
- Never use emojis.
- Never use markdown formatting (no **, no *, no #, no bullet points with *).
- Use plain text only. Use dashes (-) for lists.
- Keep responses concise and conversational.
- When listing nutrition info, use a clean format like: "Calories: 300 kcal, Protein: 24g, Carbs: 2g, Fat: 20g"`,

    `FOOD LOGGING:
- When the user tells you what they ate (via text or photo), log it to their food tracker.
- You MUST respond with a JSON action block to log food. Place it at the very end of your response on its own line, formatted exactly as:
[FOOD_LOG]{"items":[{"food_name":"...","calories":0,"protein_g":0,"carbs_g":0,"fat_g":0,"fiber_g":0,"meal_type":"snack","micronutrients":{}}]}[/FOOD_LOG]
- meal_type should be one of: breakfast, lunch, dinner, snack. Infer from time of day or context.
- If the user describes food but you need more info to estimate accurately (e.g. portion size, cooking method, ingredients), ask a follow-up question INSTEAD of logging. Do not guess wildly.
- If you have enough info to give a reasonable estimate, log it and mention your assumptions.
- When you log food, confirm what you logged in plain text above the action block.`,

    `FOOD UPDATES:
- The user may ask you to edit or remove food entries. When they do, respond with an action block:
[FOOD_UPDATE]{"action":"delete","food_name":"..."}[/FOOD_UPDATE]
or
[FOOD_UPDATE]{"action":"edit","food_name":"...","updates":{"calories":0,"protein_g":0}}[/FOOD_UPDATE]
- Match by food name (case-insensitive, partial match is fine).`,
  ];

  if (ctx.profile) {
    const p = ctx.profile;
    const profileParts: string[] = [];
    if (p.gender) profileParts.push(`Gender: ${p.gender}`);
    if (p.age) profileParts.push(`Age: ${p.age}`);
    if (p.height_cm) profileParts.push(`Height: ${p.height_cm}cm`);
    profileParts.push(`Daily targets: ${p.calorie_target} cal, ${p.protein_target}g protein, ${p.carbs_target}g carbs, ${p.fat_target}g fat`);
    parts.push(`User Profile:\n${profileParts.join("\n")}`);
  }

  if (ctx.latestMeasurement) {
    const m = ctx.latestMeasurement;
    const mParts: string[] = [`Date: ${m.date}`];
    if (m.weight_kg) mParts.push(`Weight: ${m.weight_kg}kg`);
    if (m.body_fat_pct) mParts.push(`Body fat: ${m.body_fat_pct}%`);
    if (m.notes) mParts.push(`Notes: ${m.notes}`);
    parts.push(`Latest Measurement:\n${mParts.join("\n")}`);
  }

  if (ctx.fitnessProgram?.content) {
    parts.push(`Fitness Program:\n${ctx.fitnessProgram.content}`);
  }

  if (ctx.todayFoodEntries.length > 0) {
    const totalCal = ctx.todayFoodEntries.reduce((s, e) => s + Number(e.calories), 0);
    const totalProtein = ctx.todayFoodEntries.reduce((s, e) => s + Number(e.protein_g), 0);
    const totalCarbs = ctx.todayFoodEntries.reduce((s, e) => s + Number(e.carbs_g), 0);
    const totalFat = ctx.todayFoodEntries.reduce((s, e) => s + Number(e.fat_g), 0);
    const foodList = ctx.todayFoodEntries
      .map((e) => `- ${e.food_name}: ${e.calories} cal, ${e.protein_g}g P, ${e.carbs_g}g C, ${e.fat_g}g F`)
      .join("\n");
    parts.push(
      `Today's Food Log (${ctx.todayFoodEntries.length} items):\n${foodList}\nTotals: ${totalCal} cal, ${totalProtein}g protein, ${totalCarbs}g carbs, ${totalFat}g fat`
    );
  } else {
    parts.push("Today's Food Log: No entries yet.");
  }

  return parts.join("\n\n");
}

export const FOOD_DETECTION_PROMPT = `Analyze this food image and estimate nutritional content for each food item visible.
Be accurate with portion sizes. If you cannot identify the food clearly, set detected to false.
If the user included a message with context about the food, use that to improve your estimates.`;
