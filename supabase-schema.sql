-- Run this in Supabase SQL Editor to set up the database

-- Profiles table (auto-created on signup via trigger)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  gender TEXT,
  age INTEGER,
  height_cm NUMERIC,
  calorie_target INTEGER DEFAULT 2000,
  protein_target INTEGER DEFAULT 150,
  carbs_target INTEGER DEFAULT 250,
  fat_target INTEGER DEFAULT 65,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Measurements table
CREATE TABLE measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  weight_kg NUMERIC,
  body_fat_pct NUMERIC,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Measurement photos
CREATE TABLE measurement_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  measurement_id UUID NOT NULL REFERENCES measurements(id) ON DELETE CASCADE,
  photo_path TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Food entries
CREATE TABLE food_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  food_name TEXT NOT NULL,
  calories NUMERIC DEFAULT 0,
  protein_g NUMERIC DEFAULT 0,
  carbs_g NUMERIC DEFAULT 0,
  fat_g NUMERIC DEFAULT 0,
  fiber_g NUMERIC DEFAULT 0,
  micronutrients JSONB DEFAULT '{}'::jsonb,
  source TEXT DEFAULT 'manual',
  meal_type TEXT DEFAULT 'snack',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Chat messages
CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  image_paths TEXT[] DEFAULT '{}',
  food_entry_ids UUID[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Fitness programs
CREATE TABLE fitness_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT DEFAULT 'My Program',
  content TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_measurements_user_date ON measurements(user_id, date DESC);
CREATE INDEX idx_food_entries_user_date ON food_entries(user_id, date);
CREATE INDEX idx_chat_messages_user_date ON chat_messages(user_id, date, created_at);
CREATE INDEX idx_fitness_programs_user ON fitness_programs(user_id);

-- RLS Policies
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE measurement_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE food_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE fitness_programs ENABLE ROW LEVEL SECURITY;

-- Profiles: users can only access their own
CREATE POLICY "Users can view own profile" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- Measurements: users can only access their own
CREATE POLICY "Users can view own measurements" ON measurements FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own measurements" ON measurements FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own measurements" ON measurements FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own measurements" ON measurements FOR DELETE USING (auth.uid() = user_id);

-- Measurement photos: users can access via measurement ownership
CREATE POLICY "Users can view own measurement photos" ON measurement_photos FOR SELECT
  USING (EXISTS (SELECT 1 FROM measurements WHERE measurements.id = measurement_photos.measurement_id AND measurements.user_id = auth.uid()));
CREATE POLICY "Users can insert own measurement photos" ON measurement_photos FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM measurements WHERE measurements.id = measurement_photos.measurement_id AND measurements.user_id = auth.uid()));
CREATE POLICY "Users can delete own measurement photos" ON measurement_photos FOR DELETE
  USING (EXISTS (SELECT 1 FROM measurements WHERE measurements.id = measurement_photos.measurement_id AND measurements.user_id = auth.uid()));

-- Food entries: users can only access their own
CREATE POLICY "Users can view own food entries" ON food_entries FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own food entries" ON food_entries FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own food entries" ON food_entries FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own food entries" ON food_entries FOR DELETE USING (auth.uid() = user_id);

-- Chat messages: users can only access their own
CREATE POLICY "Users can view own chat messages" ON chat_messages FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own chat messages" ON chat_messages FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Fitness programs: users can only access their own
CREATE POLICY "Users can view own fitness programs" ON fitness_programs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own fitness programs" ON fitness_programs FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own fitness programs" ON fitness_programs FOR UPDATE USING (auth.uid() = user_id);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id) VALUES (NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Storage buckets (run these separately or via Supabase dashboard)
-- INSERT INTO storage.buckets (id, name, public) VALUES ('measurement-photos', 'measurement-photos', false);
-- INSERT INTO storage.buckets (id, name, public) VALUES ('food-photos', 'food-photos', false);

-- Storage policies for measurement-photos
-- CREATE POLICY "Users can upload measurement photos" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'measurement-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
-- CREATE POLICY "Users can view own measurement photos" ON storage.objects FOR SELECT USING (bucket_id = 'measurement-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
-- CREATE POLICY "Users can delete own measurement photos" ON storage.objects FOR DELETE USING (bucket_id = 'measurement-photos' AND auth.uid()::text = (storage.foldername(name))[1]);

-- Storage policies for food-photos
-- CREATE POLICY "Users can upload food photos" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'food-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
-- CREATE POLICY "Users can view own food photos" ON storage.objects FOR SELECT USING (bucket_id = 'food-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
-- CREATE POLICY "Users can delete own food photos" ON storage.objects FOR DELETE USING (bucket_id = 'food-photos' AND auth.uid()::text = (storage.foldername(name))[1]);
