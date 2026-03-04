"use client";

import { useState, useEffect, useCallback } from "react";
import { format, addDays, subDays, startOfWeek, isSameDay, isToday } from "date-fns";
import { ChevronLeft, ChevronRight, Plus, Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { FoodEntry, Profile } from "@/lib/types/database";

export default function DashboardPage() {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FoodEntry | null>(null);
  const supabase = createClient();

  const dateStr = format(selectedDate, "yyyy-MM-dd");

  const loadData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: foodData }, { data: profileData }] = await Promise.all([
      supabase
        .from("food_entries")
        .select("*")
        .eq("user_id", user.id)
        .eq("date", dateStr)
        .order("created_at", { ascending: true }),
      supabase.from("profiles").select("*").eq("id", user.id).single(),
    ]);

    setEntries(foodData || []);
    setProfile(profileData);
  }, [dateStr, supabase]);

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
      date: dateStr,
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

  // Generate week days centered around selected date
  const weekStart = startOfWeek(selectedDate, { weekStartsOn: 1 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <div className="px-4 py-4 max-w-lg mx-auto">
      {/* Month + Navigation */}
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => setSelectedDate(subDays(selectedDate, 7))}
          className="p-2 text-gray-400 hover:text-gray-600"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="text-center">
          <span className="font-semibold text-sm">{format(selectedDate, "MMMM yyyy")}</span>
        </div>
        <button
          onClick={() => setSelectedDate(addDays(selectedDate, 7))}
          className="p-2 text-gray-400 hover:text-gray-600"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      {/* Week Strip */}
      <div className="flex gap-1 mb-5">
        {weekDays.map((day) => {
          const selected = isSameDay(day, selectedDate);
          const today = isToday(day);
          return (
            <button
              key={day.toISOString()}
              onClick={() => setSelectedDate(day)}
              className={`flex-1 flex flex-col items-center py-2 rounded-xl transition-all ${
                selected
                  ? "bg-primary text-white"
                  : today
                  ? "bg-blue-50 text-primary ring-2 ring-primary"
                  : "text-gray-500 hover:bg-gray-100"
              }`}
            >
              <span className="text-[10px] font-medium uppercase">{format(day, "EEE")}</span>
              <span className={`text-sm font-semibold mt-0.5 ${selected ? "text-white" : ""}`}>
                {format(day, "d")}
              </span>
              {today && !selected && (
                <div className="w-1 h-1 rounded-full bg-primary mt-0.5" />
              )}
            </button>
          );
        })}
      </div>

      {/* Nutrition Progress */}
      <div className="bg-white rounded-xl p-4 shadow-sm mb-4">
        <h2 className="font-semibold mb-3">Daily Progress</h2>
        <MacroBar label="Calories" current={totals.calories} target={targets.calorie_target} unit="kcal" color="bg-orange-500" />
        <MacroBar label="Protein" current={totals.protein_g} target={targets.protein_target} unit="g" color="bg-red-500" />
        <MacroBar label="Carbs" current={totals.carbs_g} target={targets.carbs_target} unit="g" color="bg-blue-500" />
        <MacroBar label="Fat" current={totals.fat_g} target={targets.fat_target} unit="g" color="bg-yellow-500" />
        {totals.fiber_g > 0 && (
          <div className="flex justify-between text-sm text-gray-500 mt-1">
            <span>Fiber</span>
            <span>{Math.round(totals.fiber_g)}g</span>
          </div>
        )}
      </div>

      {/* Micronutrients */}
      {Object.keys(micronutrients).length > 0 && (
        <div className="bg-white rounded-xl p-4 shadow-sm mb-4">
          <h2 className="font-semibold mb-3">Micronutrients</h2>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(micronutrients).map(([key, val]) => (
              <div key={key} className="flex justify-between text-sm py-1.5 px-2.5 bg-gray-50 rounded-lg">
                <span className="text-gray-600 capitalize">{key.replace(/_/g, " ")}</span>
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
            <div key={entry.id} className="flex items-center justify-between py-2.5 border-b border-gray-100 last:border-0">
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{entry.food_name}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {entry.calories} cal - {entry.protein_g}g P - {entry.carbs_g}g C - {entry.fat_g}g F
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
  const over = current > target;
  return (
    <div className="mb-3">
      <div className="flex justify-between text-sm mb-1">
        <span className="font-medium">{label}</span>
        <span className={over ? "text-red-500 font-medium" : "text-gray-500"}>
          {Math.round(current)} / {target} {unit}
        </span>
      </div>
      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${over ? "bg-red-400" : color} transition-all`} style={{ width: `${pct}%` }} />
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
