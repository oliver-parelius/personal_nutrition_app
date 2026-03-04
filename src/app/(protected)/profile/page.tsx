"use client";

import { useState, useEffect, useCallback } from "react";
import { format } from "date-fns";
import { Save, Plus, Trash2, Camera, ChevronDown, ChevronUp } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Profile, Measurement } from "@/lib/types/database";

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [saving, setSaving] = useState(false);
  const [showMeasurementForm, setShowMeasurementForm] = useState(false);
  const [expandedSection, setExpandedSection] = useState<"profile" | "measurements">("profile");
  const supabase = createClient();

  const loadData = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const [{ data: profileData }, { data: measurementData }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase.from("measurements").select("*").eq("user_id", user.id).order("date", { ascending: false }).limit(20),
    ]);

    setProfile(profileData);
    setMeasurements(measurementData || []);
  }, [supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleProfileSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const formData = new FormData(e.currentTarget);
    const body = {
      gender: formData.get("gender") as string,
      age: Number(formData.get("age")) || null,
      height_cm: Number(formData.get("height_cm")) || null,
      calorie_target: Number(formData.get("calorie_target")) || 2000,
      protein_target: Number(formData.get("protein_target")) || 150,
      carbs_target: Number(formData.get("carbs_target")) || 250,
      fat_target: Number(formData.get("fat_target")) || 65,
    };

    await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    setSaving(false);
    loadData();
  }

  async function handleMeasurementAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const body = {
      date: formData.get("date") as string,
      weight_kg: Number(formData.get("weight_kg")) || null,
      body_fat_pct: Number(formData.get("body_fat_pct")) || null,
      notes: formData.get("notes") as string || null,
    };

    await fetch("/api/measurements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    setShowMeasurementForm(false);
    loadData();
  }

  async function handlePhotoUpload(measurementId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("measurement_id", measurementId);

    await fetch("/api/measurements/photos", {
      method: "POST",
      body: formData,
    });

    loadData();
  }

  async function deleteMeasurement(id: string) {
    await fetch(`/api/measurements?id=${id}`, { method: "DELETE" });
    loadData();
  }

  return (
    <div className="px-4 py-4 max-w-lg mx-auto">
      {/* Profile Section */}
      <div className="bg-white rounded-xl shadow-sm mb-4">
        <button
          onClick={() => setExpandedSection(expandedSection === "profile" ? "measurements" : "profile")}
          className="w-full flex items-center justify-between p-4"
        >
          <h2 className="font-semibold">Profile & Targets</h2>
          {expandedSection === "profile" ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {expandedSection === "profile" && profile && (
          <form onSubmit={handleProfileSave} className="px-4 pb-4 space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs text-gray-500">Gender</label>
                <select name="gender" defaultValue={profile.gender || ""} className="w-full px-2.5 py-2 text-sm border rounded-lg">
                  <option value="">-</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-500">Age</label>
                <input name="age" type="number" defaultValue={profile.age || ""} className="w-full px-2.5 py-2 text-sm border rounded-lg" />
              </div>
              <div>
                <label className="text-xs text-gray-500">Height (cm)</label>
                <input name="height_cm" type="number" defaultValue={profile.height_cm || ""} step="any" className="w-full px-2.5 py-2 text-sm border rounded-lg" />
              </div>
            </div>

            <div className="pt-2">
              <p className="text-xs text-gray-500 font-medium mb-2">Daily Targets</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-gray-500">Calories</label>
                  <input name="calorie_target" type="number" defaultValue={profile.calorie_target} className="w-full px-2.5 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label className="text-xs text-gray-500">Protein (g)</label>
                  <input name="protein_target" type="number" defaultValue={profile.protein_target} className="w-full px-2.5 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label className="text-xs text-gray-500">Carbs (g)</label>
                  <input name="carbs_target" type="number" defaultValue={profile.carbs_target} className="w-full px-2.5 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label className="text-xs text-gray-500">Fat (g)</label>
                  <input name="fat_target" type="number" defaultValue={profile.fat_target} className="w-full px-2.5 py-2 text-sm border rounded-lg" />
                </div>
              </div>
            </div>

            <button type="submit" disabled={saving} className="w-full py-2.5 bg-primary text-white text-sm rounded-lg font-medium flex items-center justify-center gap-2 disabled:opacity-50">
              <Save size={16} /> {saving ? "Saving..." : "Save Profile"}
            </button>
          </form>
        )}
      </div>

      {/* Measurements Section */}
      <div className="bg-white rounded-xl shadow-sm">
        <button
          onClick={() => setExpandedSection(expandedSection === "measurements" ? "profile" : "measurements")}
          className="w-full flex items-center justify-between p-4"
        >
          <h2 className="font-semibold">Measurements</h2>
          <div className="flex items-center gap-2">
            {expandedSection === "measurements" ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
        </button>

        {expandedSection === "measurements" && (
          <div className="px-4 pb-4">
            <button
              onClick={() => setShowMeasurementForm(true)}
              className="w-full mb-3 py-2 border-2 border-dashed border-gray-200 rounded-lg text-sm text-gray-500 flex items-center justify-center gap-1 hover:border-primary hover:text-primary"
            >
              <Plus size={16} /> Add Measurement
            </button>

            {showMeasurementForm && (
              <form onSubmit={handleMeasurementAdd} className="bg-gray-50 rounded-lg p-3 mb-3 space-y-2">
                <input name="date" type="date" defaultValue={format(new Date(), "yyyy-MM-dd")} className="w-full px-2.5 py-2 text-sm border rounded-lg" />
                <div className="grid grid-cols-2 gap-2">
                  <input name="weight_kg" type="number" step="0.1" placeholder="Weight (kg)" className="px-2.5 py-2 text-sm border rounded-lg" />
                  <input name="body_fat_pct" type="number" step="0.1" placeholder="Body fat %" className="px-2.5 py-2 text-sm border rounded-lg" />
                </div>
                <input name="notes" placeholder="Notes (optional)" className="w-full px-2.5 py-2 text-sm border rounded-lg" />
                <div className="flex gap-2">
                  <button type="submit" className="flex-1 py-2 bg-primary text-white text-sm rounded-lg font-medium">Save</button>
                  <button type="button" onClick={() => setShowMeasurementForm(false)} className="px-4 py-2 text-sm text-gray-500 border rounded-lg">Cancel</button>
                </div>
              </form>
            )}

            {measurements.length === 0 && (
              <p className="text-gray-400 text-sm text-center py-4">No measurements yet</p>
            )}

            <div className="space-y-2">
              {measurements.map((m) => (
                <div key={m.id} className="flex items-center justify-between py-2 px-3 bg-gray-50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium">{format(new Date(m.date + "T12:00:00"), "MMM d, yyyy")}</p>
                    <p className="text-xs text-gray-500">
                      {m.weight_kg && `${m.weight_kg} kg`}
                      {m.weight_kg && m.body_fat_pct && " · "}
                      {m.body_fat_pct && `${m.body_fat_pct}% BF`}
                      {m.notes && ` · ${m.notes}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <label className="p-1.5 text-gray-400 hover:text-primary cursor-pointer">
                      <Camera size={14} />
                      <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handlePhotoUpload(m.id, e)} />
                    </label>
                    <button onClick={() => deleteMeasurement(m.id)} className="p-1.5 text-gray-400 hover:text-red-500">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
