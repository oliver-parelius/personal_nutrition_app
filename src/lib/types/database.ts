export interface Profile {
  id: string;
  gender: string | null;
  age: number | null;
  height_cm: number | null;
  calorie_target: number;
  protein_target: number;
  carbs_target: number;
  fat_target: number;
  created_at: string;
  updated_at: string;
}

export interface Measurement {
  id: string;
  user_id: string;
  date: string;
  weight_kg: number | null;
  body_fat_pct: number | null;
  notes: string | null;
  created_at: string;
}

export interface MeasurementPhoto {
  id: string;
  measurement_id: string;
  photo_path: string;
  created_at: string;
}

export interface FoodEntry {
  id: string;
  user_id: string;
  date: string;
  food_name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  micronutrients: Record<string, number>;
  source: string;
  meal_type: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  user_id: string;
  date: string;
  role: "user" | "assistant";
  content: string;
  image_paths: string[];
  food_entry_ids: string[];
  created_at: string;
}

export interface FitnessProgram {
  id: string;
  user_id: string;
  title: string;
  content: string;
  updated_at: string;
}

export interface DailyNutrition {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  micronutrients: Record<string, number>;
}
