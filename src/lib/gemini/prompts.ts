import { Profile, Measurement, FoodEntry, FitnessProgram } from "@/lib/types/database";

interface PromptContext {
  profile: Profile | null;
  latestMeasurement: Measurement | null;
  fitnessProgram: FitnessProgram | null;
  todayFoodEntries: FoodEntry[];
}

export function buildSystemPrompt(ctx: PromptContext): string {
  const parts: string[] = [
    "You are a helpful nutrition and health assistant. You help users track their food intake, analyze food photos, and provide health and fitness guidance.",
    "When the user sends a food photo, detect all food items and provide nutritional estimates. Be specific and accurate.",
    "Keep responses concise and actionable. Use a friendly, encouraging tone.",
  ];

  if (ctx.profile) {
    const p = ctx.profile;
    const profileParts: string[] = [];
    if (p.gender) profileParts.push(`Gender: ${p.gender}`);
    if (p.age) profileParts.push(`Age: ${p.age}`);
    if (p.height_cm) profileParts.push(`Height: ${p.height_cm}cm`);
    profileParts.push(`Daily targets: ${p.calorie_target} cal, ${p.protein_target}g protein, ${p.carbs_target}g carbs, ${p.fat_target}g fat`);
    parts.push(`\nUser Profile:\n${profileParts.join("\n")}`);
  }

  if (ctx.latestMeasurement) {
    const m = ctx.latestMeasurement;
    const mParts: string[] = [`Date: ${m.date}`];
    if (m.weight_kg) mParts.push(`Weight: ${m.weight_kg}kg`);
    if (m.body_fat_pct) mParts.push(`Body fat: ${m.body_fat_pct}%`);
    if (m.notes) mParts.push(`Notes: ${m.notes}`);
    parts.push(`\nLatest Measurement:\n${mParts.join("\n")}`);
  }

  if (ctx.fitnessProgram?.content) {
    parts.push(`\nFitness Program:\n${ctx.fitnessProgram.content}`);
  }

  if (ctx.todayFoodEntries.length > 0) {
    const totalCal = ctx.todayFoodEntries.reduce((s, e) => s + e.calories, 0);
    const totalProtein = ctx.todayFoodEntries.reduce((s, e) => s + e.protein_g, 0);
    const totalCarbs = ctx.todayFoodEntries.reduce((s, e) => s + e.carbs_g, 0);
    const totalFat = ctx.todayFoodEntries.reduce((s, e) => s + e.fat_g, 0);
    const foodList = ctx.todayFoodEntries
      .map((e) => `- ${e.food_name}: ${e.calories} cal, ${e.protein_g}g P, ${e.carbs_g}g C, ${e.fat_g}g F`)
      .join("\n");
    parts.push(
      `\nToday's Food Log (${ctx.todayFoodEntries.length} items):\n${foodList}\nTotals: ${totalCal} cal, ${totalProtein}g protein, ${totalCarbs}g carbs, ${totalFat}g fat`
    );
  } else {
    parts.push("\nToday's Food Log: No entries yet.");
  }

  return parts.join("\n\n");
}

export const FOOD_DETECTION_PROMPT = `Analyze this food image. Detect all food items visible and estimate their nutritional content.
For each item, provide: food name, calories, protein, carbs, fat, fiber, meal type, and key micronutrients.
Be as accurate as possible with portion size estimation. If no food is detected, set detected to false.`;
