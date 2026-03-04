import { getGeminiClient, GEMINI_MODEL } from "./client";
import { foodDetectionSchema, foodDetectionJsonSchema, type FoodDetection } from "./schemas";
import { FOOD_DETECTION_PROMPT } from "./prompts";

export async function detectFoodFromImage(
  imageBase64: string,
  mimeType: string = "image/jpeg"
): Promise<FoodDetection> {
  const client = getGeminiClient();

  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType, data: imageBase64 } },
          { text: FOOD_DETECTION_PROMPT },
        ],
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: foodDetectionJsonSchema as never,
    },
  });

  const text = response.text ?? "{}";
  const parsed = JSON.parse(text);
  return foodDetectionSchema.parse(parsed);
}
