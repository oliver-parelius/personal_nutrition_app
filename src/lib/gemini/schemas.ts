import { z } from "zod";

export const foodItemSchema = z.object({
  food_name: z.string(),
  calories: z.number(),
  protein_g: z.number(),
  carbs_g: z.number(),
  fat_g: z.number(),
  fiber_g: z.number(),
  meal_type: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  micronutrients: z.record(z.string(), z.number()),
});

export const foodDetectionSchema = z.object({
  detected: z.boolean(),
  items: z.array(foodItemSchema),
  description: z.string(),
});

export type FoodItem = z.infer<typeof foodItemSchema>;
export type FoodDetection = z.infer<typeof foodDetectionSchema>;

// Static JSON schema for Gemini's structured output
export const foodDetectionJsonSchema = {
  type: "object",
  properties: {
    detected: { type: "boolean" },
    description: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          food_name: { type: "string" },
          calories: { type: "number" },
          protein_g: { type: "number" },
          carbs_g: { type: "number" },
          fat_g: { type: "number" },
          fiber_g: { type: "number" },
          meal_type: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
          micronutrients: { type: "object" },
        },
        required: ["food_name", "calories", "protein_g", "carbs_g", "fat_g", "fiber_g", "meal_type", "micronutrients"],
      },
    },
  },
  required: ["detected", "items", "description"],
};
