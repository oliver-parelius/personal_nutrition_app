"use client";

import { useState, useEffect, useCallback } from "react";
import { format, addDays, subDays } from "date-fns";
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { FoodEntry, Profile } from "@/lib/types/database";

export default function DashboardPage() {
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FoodEntry | null>(null);
  const supabase = createClient();

  const loadData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: foodData }, { data: profileData }] = await Promise.all([
      supabase
        .from("food_entries")
        .select("*")
        .eq("user_id", user.id)
        .eq("date", date)
        .order("created_at", { ascending: true }),
      supabase.from("profiles").select("*").eq("id", user.id).single(),
    ]);

    setEntries(foodData || []);
    setProfile(profileData);
  }, [date, supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totals = entries.reduce(
    (acc, e) => ({
      calories: acc.calories + Number(e.calories),
      protein_g: acc.protein_g + Number(e.protein_g),
      carbs_g: acc.carbs_g + Number(e.carbs_g),
      fat_g: acc.fat_g + Number(e.fat_g),
      fiber_g: acc.fiber_g + Number(e.fiber_g),
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 }
  );

  // Aggregate micronutrients
  const micronutrients: Record<string, number> = {};
  entries.forEach((e) => {
    if (e.micronutrients && typeof e.micronutrients === "object") {
      Object.entries(e.micronutrients).forEach(([key, val]) => {
        micronutrients[key] = (micronutrients[key] || 0) + Number(val);
      });
    }
  });

  async function deleteEntry(id: string) {
    await fetch(`/api/food/${id}`, { method: "DELETE" });
    loadData();
  }

  async function handleAddOrEdit(formData: FormData) {
    const body = {
      date,
      food_name: formData.get("food_name") as string,
      calories: Number(formData.get("calories")),
      protein_g: Number(formData.get("protein_g")),
      carbs_g: Number(formData.get("carbs_g")),
      fat_g: Number(formData.get("fat_g")),
      fiber_g: Number(formData.get("fiber_g")),
      meal_type: formData.get("meal_type") as string,
    };

    if (editingEntry) {
      await fetch(`/api/food/${editingEntry.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setEditingEntry(null);
    } else {
      await fetch("/api/food", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setShowAddForm(false);
    }
    loadData();
  }

  const targets = profile || { calorie_target: 2000, protein_target: 150, carbs_target: 250, fat_target: 65 };

  return (
    <div className="px-4 py-4 max-w-lg mx-auto">
      {/* Date Navigation */}
      <div className="flex items-center justify-between mb-6">
        <button onClick={() => setDate(format(subDays(new Date(date + "T12:00:00"), 1), "yyyy-MM-dd"))} className="p-2">
          <ChevronLeft size={20} />
        </button>
        <div className="text-center">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="text-center font-semibold bg-transparent border-none focus:outline-none"
          />
        </div>
        <button onClick={() => setDate(format(addDays(new Date(date + "T12:00:00"), 1), "yyyy-MM-dd"))} className="p-2">
          <ChevronRight size={20} />
        </button>
      </div>

      {/* Nutrition Progress */}
      <div className="bg-white rounded-xl p-4 shadow-sm mb-4">
        <h2 className="font-semibold mb-3">Daily Progress</h2>
        <MacroBar label="Calories" current={totals.calories} target={targets.calorie_target} unit="kcal" color="bg-orange-500" />
        <MacroBar label="Protein" current={totals.protein_g} target={targets.protein_target} unit="g" color="bg-red-500" />
        <MacroBar label="Carbs" current={totals.carbs_g} target={targets.carbs_target} unit="g" color="bg-blue-500" />
        <MacroBar label="Fat" current={totals.fat_g} target={targets.fat_target} unit="g" color="bg-yellow-500" />
      </div>

      {/* Micronutrients */}
      {Object.keys(micronutrients).length > 0 && (
        <div className="bg-white rounded-xl p-4 shadow-sm mb-4">
          <h2 className="font-semibold mb-3">Micronutrients</h2>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(micronutrients).map(([key, val]) => (
              <div key={key} className="flex justify-between text-sm py-1 px-2 bg-gray-50 rounded">
                <span className="text-gray-600">{key.replace(/_/g, " ")}</span>
                <span className="font-medium">{Math.round(val * 10) / 10}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Food Log */}
      <div className="bg-white rounded-xl p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">Food Log</h2>
          <button
            onClick={() => { setShowAddForm(true); setEditingEntry(null); }}
            className="flex items-center gap-1 text-sm text-primary font-medium"
          >
            <Plus size={16} /> Add
          </button>
        </div>

        {(showAddForm || editingEntry) && (
          <FoodForm
            entry={editingEntry}
            onSubmit={handleAddOrEdit}
            onCancel={() => { setShowAddForm(false); setEditingEntry(null); }}
          />
        )}

        {entries.length === 0 && !showAddForm && (
          <p className="text-gray-400 text-sm text-center py-4">No food entries yet</p>
        )}

        <div className="space-y-2">
          {entries.map((entry) => (
            <div key={entry.id} className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{entry.food_name}</p>
                <p className="text-xs text-gray-500">
                  {entry.calories} cal · {entry.protein_g}P · {entry.carbs_g}C · {entry.fat_g}F
                </p>
              </div>
              <div className="flex items-center gap-1 ml-2">
                <span className="text-xs text-gray-400 capitalize mr-1">{entry.meal_type}</span>
                <button onClick={() => { setEditingEntry(entry); setShowAddForm(false); }} className="p-1.5 text-gray-400 hover:text-gray-600">
                  <Pencil size={14} />
                </button>
                <button onClick={() => deleteEntry(entry.id)} className="p-1.5 text-gray-400 hover:text-red-500">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function MacroBar({ label, current, target, unit, color }: {
  label: string; current: number; target: number; unit: string; color: string;
}) {
  const pct = Math.min((current / target) * 100, 100);
  return (
    <div className="mb-3">
      <div className="flex justify-between text-sm mb-1">
        <span className="font-medium">{label}</span>
        <span className="text-gray-500">
          {Math.round(current)} / {target} {unit}
        </span>
      </div>
      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function FoodForm({ entry, onSubmit, onCancel }: {
  entry: FoodEntry | null;
  onSubmit: (data: FormData) => void;
  onCancel: () => void;
}) {
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onSubmit(new FormData(e.currentTarget)); }}
      className="bg-gray-50 rounded-lg p-3 mb-3 space-y-2"
    >
      <input name="food_name" defaultValue={entry?.food_name || ""} placeholder="Food name" required
        className="w-full px-2.5 py-2 text-sm border rounded-lg" />
      <div className="grid grid-cols-2 gap-2">
        <input name="calories" type="number" defaultValue={entry?.calories || ""} placeholder="Calories" step="any"
          className="px-2.5 py-2 text-sm border rounded-lg" />
        <input name="protein_g" type="number" defaultValue={entry?.protein_g || ""} placeholder="Protein (g)" step="any"
          className="px-2.5 py-2 text-sm border rounded-lg" />
        <input name="carbs_g" type="number" defaultValue={entry?.carbs_g || ""} placeholder="Carbs (g)" step="any"
          className="px-2.5 py-2 text-sm border rounded-lg" />
        <input name="fat_g" type="number" defaultValue={entry?.fat_g || ""} placeholder="Fat (g)" step="any"
          className="px-2.5 py-2 text-sm border rounded-lg" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input name="fiber_g" type="number" defaultValue={entry?.fiber_g || ""} placeholder="Fiber (g)" step="any"
          className="px-2.5 py-2 text-sm border rounded-lg" />
        <select name="meal_type" defaultValue={entry?.meal_type || "snack"} className="px-2.5 py-2 text-sm border rounded-lg">
          <option value="breakfast">Breakfast</option>
          <option value="lunch">Lunch</option>
          <option value="dinner">Dinner</option>
          <option value="snack">Snack</option>
        </select>
      </div>
      <div className="flex gap-2">
        <button type="submit" className="flex-1 py-2 bg-primary text-white text-sm rounded-lg font-medium">
          {entry ? "Update" : "Add"}
        </button>
        <button type="button" onClick={onCancel} className="px-4 py-2 text-sm text-gray-500 border rounded-lg">
          Cancel
        </button>
      </div>
    </form>
  );
}
