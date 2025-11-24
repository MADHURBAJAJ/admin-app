"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

type AiPromptTemplate = {
  id: string;
  purpose_key: string;
  title: string;
  category: string | null;
  description: string | null;
  system_prompt: string;
  user_prompt: string | null;
  output_type: string | null;
  model: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

const EMPTY_PROMPT: Partial<AiPromptTemplate> = {
  purpose_key: "",
  title: "",
  category: "",
  description: "",
  system_prompt: "",
  user_prompt: "",
  output_type: "markdown",
  model: "gpt-5.1-mini",
  is_active: true,
};

export default function PromptManager() {
  const [prompts, setPrompts] = useState<AiPromptTemplate[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState<Partial<AiPromptTemplate> | null>(null);

  // Fetch prompts
  const fetchPrompts = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("ai_prompt_templates")
      .select("*")
      .order("purpose_key", { ascending: true });

    if (error) {
      console.error(error);
      toast.error("Failed to load prompts");
    } else {
      setPrompts(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchPrompts();
  }, []);

  const openNewDialog = () => {
    setEditingPrompt({ ...EMPTY_PROMPT });
    setDialogOpen(true);
  };

  const openEditDialog = (prompt: AiPromptTemplate) => {
    setEditingPrompt({ ...prompt });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!editingPrompt) return;
    if (!editingPrompt.purpose_key || !editingPrompt.title || !editingPrompt.system_prompt) {
      toast.error("purpose_key, title and system_prompt are required.");
      return;
    }

    setSaving(true);

    const payload = {
      purpose_key: editingPrompt.purpose_key.trim(),
      title: editingPrompt.title?.trim(),
      category: editingPrompt.category?.trim() || null,
      description: editingPrompt.description?.trim() || null,
      system_prompt: editingPrompt.system_prompt,
      user_prompt: editingPrompt.user_prompt || null,
      output_type: editingPrompt.output_type || "markdown",
      model: editingPrompt.model || "gpt-5.1-mini",
      is_active: editingPrompt.is_active ?? true,
    };

    let error;
    if (editingPrompt.id) {
      // update
      const res = await supabase
        .from("ai_prompt_templates")
        .update(payload)
        .eq("id", editingPrompt.id);
      error = res.error;
    } else {
      // insert
      const res = await supabase.from("ai_prompt_templates").insert(payload);
      error = res.error;
    }

    if (error) {
      console.error(error);
      toast.error("Failed to save prompt");
    } else {
      toast.success("Prompt saved");
      setDialogOpen(false);
      setEditingPrompt(null);
      fetchPrompts();
    }

    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this prompt template?")) return;
    const { error } = await supabase.from("ai_prompt_templates").delete().eq("id", id);
    if (error) {
      console.error(error);
      toast.error("Failed to delete");
    } else {
      toast.success("Deleted");
      setPrompts((prev) => prev.filter((p) => p.id !== id));
    }
  };

  const toggleActive = async (prompt: AiPromptTemplate) => {
    const newVal = !prompt.is_active;
    const { error } = await supabase
      .from("ai_prompt_templates")
      .update({ is_active: newVal })
      .eq("id", prompt.id);

    if (error) {
      console.error(error);
      toast.error("Failed to update status");
      return;
    }
    setPrompts((prev) =>
      prev.map((p) => (p.id === prompt.id ? { ...p, is_active: newVal } : p))
    );
  };

  return (
    <div className="space-y-4">
      {/* Header actions */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Prompt Templates</h2>
        <Button onClick={openNewDialog}>
          <Plus className="w-4 h-4 mr-1" /> New Prompt
        </Button>
      </div>

      {/* Table */}
      <div className="border rounded-xl overflow-hidden">
        <div className="grid grid-cols-6 gap-2 px-4 py-2 bg-muted text-xs font-semibold">
          <div>Purpose Key</div>
          <div>Title</div>
          <div>Category</div>
          <div>Output</div>
          <div>Active</div>
          <div className="text-right">Actions</div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            <span className="text-sm text-muted-foreground">Loading prompts…</span>
          </div>
        ) : prompts.length === 0 ? (
          <div className="p-4 text-sm text-muted-foreground">
            No prompts yet. Click “New Prompt” to create one.
          </div>
        ) : (
          prompts.map((p) => (
            <div
              key={p.id}
              className="grid grid-cols-6 gap-2 px-4 py-2 border-t text-sm items-center"
            >
              <div className="font-mono text-xs truncate">{p.purpose_key}</div>
              <div className="truncate">{p.title}</div>
              <div className="truncate">{p.category || "—"}</div>
              <div className="truncate">{p.output_type || "markdown"}</div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={p.is_active}
                  onCheckedChange={() => toggleActive(p)}
                />
                <span className="text-xs text-muted-foreground">
                  {p.is_active ? "Active" : "Inactive"}
                </span>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  size="icon"
                  variant="outline"
                  onClick={() => openEditDialog(p)}
                >
                  <Pencil className="w-4 h-4" />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  className="text-red-500"
                  onClick={() => handleDelete(p.id)}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingPrompt?.id ? "Edit Prompt Template" : "New Prompt Template"}
            </DialogTitle>
          </DialogHeader>

          {editingPrompt && (
            <div className="space-y-4 mt-2">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Purpose Key (unique)</Label>
                  <Input
                    value={editingPrompt.purpose_key || ""}
                    onChange={(e) =>
                      setEditingPrompt((prev) => ({
                        ...prev!,
                        purpose_key: e.target.value,
                      }))
                    }
                    placeholder="e.g. mind-map, teaching-plan"
                  />
                </div>
                <div>
                  <Label>Title (display name)</Label>
                  <Input
                    value={editingPrompt.title || ""}
                    onChange={(e) =>
                      setEditingPrompt((prev) => ({
                        ...prev!,
                        title: e.target.value,
                      }))
                    }
                    placeholder="e.g. Chapter Mind Map"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label>Category</Label>
                  <Input
                    value={editingPrompt.category || ""}
                    onChange={(e) =>
                      setEditingPrompt((prev) => ({
                        ...prev!,
                        category: e.target.value,
                      }))
                    }
                    placeholder="chapter / questions / summary"
                  />
                </div>
                <div>
                  <Label>Output Type</Label>
                  <Input
                    value={editingPrompt.output_type || "markdown"}
                    onChange={(e) =>
                      setEditingPrompt((prev) => ({
                        ...prev!,
                        output_type: e.target.value,
                      }))
                    }
                    placeholder="markdown / json / plan_json"
                  />
                </div>
                <div>
                  <Label>Model</Label>
                  <Input
                    value={editingPrompt.model || "gpt-5.1-mini"}
                    onChange={(e) =>
                      setEditingPrompt((prev) => ({
                        ...prev!,
                        model: e.target.value,
                      }))
                    }
                    placeholder="gpt-5.1-mini / gpt-5.1 / etc."
                  />
                </div>
              </div>

              <div>
                <Label>Description</Label>
                <Textarea
                  value={editingPrompt.description || ""}
                  onChange={(e) =>
                    setEditingPrompt((prev) => ({
                      ...prev!,
                      description: e.target.value,
                    }))
                  }
                  rows={2}
                  placeholder="Short description for admins."
                />
              </div>

              <div>
                <Label>System Prompt</Label>
                <Textarea
                  value={editingPrompt.system_prompt || ""}
                  onChange={(e) =>
                    setEditingPrompt((prev) => ({
                      ...prev!,
                      system_prompt: e.target.value,
                    }))
                  }
                  rows={5}
                  placeholder="Goes into OpenAI 'system' role."
                />
              </div>

              <div>
                <Label>Base User Prompt</Label>
                <Textarea
                  value={editingPrompt.user_prompt || ""}
                  onChange={(e) =>
                    setEditingPrompt((prev) => ({
                      ...prev!,
                      user_prompt: e.target.value,
                    }))
                  }
                  rows={5}
                  placeholder="Core instructions. Hierarchy + resources will be appended in code."
                />
              </div>

              <div className="flex items-center gap-2">
                <Switch
                  checked={editingPrompt.is_active ?? true}
                  onCheckedChange={(checked: boolean) =>
                    setEditingPrompt((prev) => ({
                      ...prev!,
                      is_active: checked,
                    }))
                  }
                />
                <span>Active</span>
              </div>
            </div>
          )}

          <DialogFooter className="mt-4">
            <Button
              variant="outline"
              onClick={() => {
                setDialogOpen(false);
                setEditingPrompt(null);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
