"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Save, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { FitnessProgram } from "@/lib/types/database";

export default function FitnessPage() {
  const [program, setProgram] = useState<FitnessProgram | null>(null);
  const [title, setTitle] = useState("My Program");
  const [content, setContent] = useState("");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const supabase = createClient();

  const loadProgram = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("fitness_programs")
      .select("*")
      .eq("user_id", user.id)
      .limit(1)
      .single();

    if (data) {
      setProgram(data);
      setTitle(data.title);
      setContent(data.content);
    }
  }, [supabase]);

  useEffect(() => {
    loadProgram();
  }, [loadProgram]);

  function autoSave(newTitle: string, newContent: string) {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(async () => {
      setSaveStatus("saving");
      await fetch("/api/fitness", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle, content: newContent }),
      });
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    }, 1000);
  }

  function handleTitleChange(val: string) {
    setTitle(val);
    autoSave(val, content);
  }

  function handleContentChange(val: string) {
    setContent(val);
    autoSave(title, val);
  }

  return (
    <div className="px-4 py-4 max-w-lg mx-auto">
      <div className="bg-white rounded-xl shadow-sm p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Fitness Program</h2>
          <div className="text-sm text-gray-400 flex items-center gap-1">
            {saveStatus === "saving" && (
              <>
                <Save size={14} className="animate-pulse" /> Saving...
              </>
            )}
            {saveStatus === "saved" && (
              <>
                <Check size={14} className="text-green-500" /> Saved
              </>
            )}
          </div>
        </div>

        <input
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="Program title"
          className="w-full px-3 py-2 text-sm font-medium border rounded-lg mb-3 focus:outline-none focus:ring-2 focus:ring-primary"
        />

        <textarea
          value={content}
          onChange={(e) => handleContentChange(e.target.value)}
          placeholder="Write your workout program here...

Example:
Monday - Push
• Bench Press 4x8
• OHP 3x10
• Lateral Raises 3x15

Tuesday - Pull
• Deadlift 3x5
• Barbell Rows 4x8
• Bicep Curls 3x12"
          rows={20}
          className="w-full px-3 py-2.5 text-sm border rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-primary leading-relaxed"
        />
      </div>
    </div>
  );
}
