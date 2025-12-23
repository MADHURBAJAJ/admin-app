"use client";

import { useEffect, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Trash2, Eye, Pencil } from "lucide-react";
import { toast } from "sonner";

/* ------------------------------------------------------
   TYPES
------------------------------------------------------- */
type SimpleItem = { id: string; name: string };

type ExtractTabProps = {
  courses: SimpleItem[];
  levels: SimpleItem[];
  groups: SimpleItem[];
  papers: SimpleItem[];
  subjects: SimpleItem[];
  courseId: string;
  levelId: string;
  groupId: string;
  paperId: string;
  subjectId: string;
  onCourseChangeAction: (id: string) => void;
  onLevelChangeAction: (id: string) => void;
  onGroupChangeAction: (id: string) => void;
  onPaperChangeAction: (id: string) => void;
  onSubjectChangeAction: (id: string) => void;
  validateHierarchyAction: () => boolean;
};

export default function ExtractTab(props: ExtractTabProps) {
  const {
    courseId,
    levelId,
    groupId,
    paperId,
    subjectId,
    validateHierarchyAction,
  } = props;

  const [running, setRunning] = useState(false);
  const [pypList, setPypList] = useState<any[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [viewPaper, setViewPaper] = useState<any | null>(null);
  const [editingPaper, setEditingPaper] = useState<any | null>(null);
  const [newLabel, setNewLabel] = useState("");

  const [viewReconstructed, setViewReconstructed] = useState<any | null>(null);
  const [reconstructedContent, setReconstructedContent] = useState<string>("");

  const [splitPreview, setSplitPreview] = useState<any | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleteOptions, setDeleteOptions] = useState({
    delete_pdf: false,
    delete_extracted: false,
    delete_reconstructed: false,
  });

  /* ------------------------------------------------------
     STRICT MODE SAFE REQUEST HANDLER
------------------------------------------------------- */
  const requestId = useRef(0);

  const loadPapers = async () => {
    const current = ++requestId.current;

    console.log("[ExtractTab] 🔄 loadPapers START id:", current);

    try {
      if (!courseId) {
        console.log("[ExtractTab] ❌ No courseId → abort load");
        return;
      }

      const q = new URLSearchParams();
      q.set("course_id", courseId);
      if (levelId) q.set("level_id", levelId);
      if (groupId) q.set("group_id", groupId);
      if (paperId) q.set("paper_id", paperId);
      if (subjectId) q.set("subject_id", subjectId);

      const url = `/api/pyp/list?${q.toString()}`;
      console.log("[ExtractTab] 📡 Fetch:", url);

      const res = await fetch(url, { cache: "no-store" });
      const json = await res.json();

      // Ignore outdated response
      if (current !== requestId.current) {
        console.log("[ExtractTab] ⏭ IGNORE outdated response id:", current);
        return;
      }

      console.log("[ExtractTab] ✅ APPLY list id:", current, json.data);
      setPypList(json.data || []);
    } catch (err) {
      console.error("[ExtractTab] ❌ loadPapers error:", err);
    }
  };

  /* ------------------------------------------------------
     LOAD WHEN FILTERS CHANGE
------------------------------------------------------- */
  useEffect(() => {
    console.log("[ExtractTab] 🎯 Filters changed → reload list");
    loadPapers();
  }, [courseId, levelId, groupId, paperId, subjectId]);

  /* ------------------------------------------------------
     AUTO REFRESH WHILE PROCESSING
------------------------------------------------------- */
  useEffect(() => {
    const hasProcessing = pypList.some(
      (p) =>
        p.extraction_status === "PROCESSING" ||
        p.reconstructed_status === "PROCESSING"
    );

    console.log("[ExtractTab] 🔁 Auto-refresh check:", {
      hasProcessing,
      pypCount: pypList.length,
      statuses: pypList.map((p) => ({
        id: p.id,
        extraction: p.extraction_status,
        recon: p.reconstructed_status,
      })),
    });

    if (!hasProcessing) return;

    const interval = setInterval(loadPapers, 5000);
    return () => clearInterval(interval);
  }, [pypList]);

  /* ------------------------------------------------------
     RUN EXTRACTION
------------------------------------------------------- */
  const handleExtract = async () => {
    console.log("[ExtractTab] ▶ handleExtract clicked");

    if (!validateHierarchyAction()) return;

    setRunning(true);

    try {
      const payload = {
        course_id: courseId,
        level_id: levelId,
        group_id: groupId,
        paper_id: paperId,
        subject_id: subjectId,
      };

      console.log("[ExtractTab] 📡 POST extract:", payload);

      const res = await fetch("/api/pyp/extract", {
        method: "POST",
        body: JSON.stringify(payload),
        headers: { "Content-Type": "application/json" },
      });

      const json = await res.json();
      console.log("[ExtractTab] ✅ extract response:", json);

      toast.success("Extraction started.");
      loadPapers();
    } catch (err) {
      console.error("[ExtractTab] ❌ handleExtract error:", err);
    }

    setRunning(false);
  };

  /* ------------------------------------------------------
     RETRY SINGLE EXTRACTION
------------------------------------------------------- */
  const retryExtract = async (id: string) => {
    console.log("[ExtractTab] 🔁 retryExtract:", id);

    await fetch("/api/pyp/extract-one", {
      method: "POST",
      body: JSON.stringify({ paper_id: id }),
      headers: { "Content-Type": "application/json" },
    });

    loadPapers();
  };

  /* ------------------------------------------------------
     FETCH RECONSTRUCTED OUTPUT
------------------------------------------------------- */
  const loadReconstructedOutput = async (id: string) => {
    console.log("[ExtractTab] 📥 loadReconstructed:", id);

    const res = await fetch(`/api/pyp/get-reconstructed?pyp_id=${id}`);
    const json = await res.json();

    if (!json.success) {
      toast.error("No reconstructed output found");
      return;
    }

    setReconstructedContent(json.data.output_content || "");
    setViewReconstructed(json.data);
  };

  /* ------------------------------------------------------
     SAVE LABEL
------------------------------------------------------- */
  const saveLabel = async () => {
    const payload = { id: editingPaper.id, attempt_label: newLabel };

    console.log("[ExtractTab] ✏ saveLabel:", payload);

    const res = await fetch("/api/pyp/update-label", {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "Content-Type": "application/json" },
    });

    const json = await res.json();

    json.success ? toast.success("Updated!") : toast.error("Failed");

    setEditingPaper(null);
    loadPapers();
  };

  /* ------------------------------------------------------
     DELETE OPTIONS
------------------------------------------------------- */
  const confirmDelete = async () => {
    console.log("[ExtractTab] 🗑 DELETE:", { id: deleteTarget.id, deleteOptions });

    const res = await fetch("/api/pyp/delete", {
      method: "POST",
      body: JSON.stringify({ id: deleteTarget.id, ...deleteOptions }),
      headers: { "Content-Type": "application/json" },
    });

    const json = await res.json();

    json.success ? toast.success("Deleted") : toast.error(json.error);

    setDeleteTarget(null);
    loadPapers();
  };

  /* ------------------------------------------------------
     RENDER UI
------------------------------------------------------- */
  return (
    <div className="mt-6 space-y-6">

      {/* HEADER */}
      <div className="flex items-center gap-4">
        <Button size="sm" disabled={running} onClick={handleExtract}>
          {running && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
          Run Extraction
        </Button>
      </div>

      {/* STATUS BOX */}
      {pypList.length > 0 && (
        <div className="p-4 border rounded bg-gray-50">
          <p>Total Papers: {pypList.length}</p>

          <p className="text-xs mt-1">
            Extraction → Done:{" "}
            {pypList.filter((p) => p.extraction_status === "DONE").length}
            {" | "}
            Processing:{" "}
            {pypList.filter((p) => p.extraction_status === "PROCESSING").length}
            {" | "}
            Failed:{" "}
            {pypList.filter((p) => p.extraction_status === "FAILED").length}
          </p>

          <p className="text-xs">
            Reconstruction → Done:{" "}
            {pypList.filter((p) => p.reconstructed_status === "DONE").length}
            {" | "}
            Processing:{" "}
            {
              pypList.filter(
                (p) => p.reconstructed_status === "PROCESSING"
              ).length
            }
            {" | "}
            Failed:{" "}
            {pypList.filter((p) => p.reconstructed_status === "FAILED").length}
          </p>
        </div>
      )}

      {/* LIST */}
      <div className="border rounded divide-y">
        {loadingList && (
          <div className="p-4 text-center text-sm">Loading…</div>
        )}

        {!loadingList && pypList.length === 0 && (
          <div className="p-4 text-sm text-gray-500">No papers uploaded.</div>
        )}

        {pypList.map((p) => {
          const pdfUrl =
            p.storage_path &&
            `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/pyp-raw-pdfs/${p.storage_path}`;

          return (
            <div key={p.id} className="p-4">
              <div className="flex justify-between items-start">
                <div>
                  <p className="font-medium">{p.attempt_label}</p>

                  <p className="text-xs text-gray-600">
                    Extraction: {p.extraction_status}
                  </p>
                  <p className="text-xs text-gray-700">
                    Reconstruction: {p.reconstructed_status || "NOT_STARTED"}
                  </p>
                </div>

                {/* ACTION BUTTONS */}
                <div className="flex gap-2 flex-wrap">

                  {pdfUrl && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setViewPaper({ pdfUrl, ...p })}
                    >
                      <Eye className="h-4 w-4 mr-1" /> View
                    </Button>
                  )}

                  {p.reconstructed_status === "DONE" && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => loadReconstructedOutput(p.id)}
                      >
                        <Eye className="h-4 w-4 mr-1" /> Reconstructed
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          await loadReconstructedOutput(p.id);
                          setSplitPreview({ pdfUrl, ...p });
                        }}
                      >
                        Split View
                      </Button>
                    </>
                  )}

                  {p.reconstructed_status === "FAILED" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={async () => {
                        await fetch("/api/pyp/auto-reconstruct", {
                          method: "POST",
                          body: JSON.stringify({ pyp_id: p.id }),
                        });

                        toast.success("Reconstruction restarted");
                        loadPapers();
                      }}
                    >
                      Retry Recon
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditingPaper(p);
                      setNewLabel(p.attempt_label);
                    }}
                  >
                    <Pencil className="h-4 w-4 mr-1" />
                    Edit
                  </Button>

                  {p.extraction_status === "FAILED" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => retryExtract(p.id)}
                    >
                      Retry
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setDeleteTarget(p)}
                  >
                    <Trash2 className="h-4 w-4 mr-1" /> Delete
                  </Button>
                </div>
              </div>

              <p className="text-xs text-gray-500 mt-2 whitespace-pre-wrap">
                {p.progress_log || "No log"}
              </p>
            </div>
          );
        })}
      </div>

      {/* VIEW PDF MODAL */}
      {viewPaper && (
        <Modal title={viewPaper.attempt_label} onClose={() => setViewPaper(null)}>
          <iframe src={viewPaper.pdfUrl} className="w-full h-full" />
        </Modal>
      )}

      {/* VIEW RECONSTRUCTED MODAL */}
      {viewReconstructed && (
        <Modal
          title={`Reconstructed Output – ${viewReconstructed.pyp_id}`}
          onClose={() => setViewReconstructed(null)}
        >
          <div className="p-4 overflow-auto whitespace-pre-wrap text-sm">
            {reconstructedContent}
          </div>
        </Modal>
      )}

      {/* SPLIT VIEW MODAL */}
      {splitPreview && (
        <Modal title="Split View" onClose={() => setSplitPreview(null)}>
          <div className="grid grid-cols-3 h-full">
            <iframe src={splitPreview.pdfUrl} className="border-r" />
            <div className="p-3 text-xs overflow-auto border-r whitespace-pre-wrap">
              {splitPreview.raw_text || "No OCR text"}
            </div>
            <div className="p-3 text-xs overflow-auto whitespace-pre-wrap">
              {reconstructedContent}
            </div>
          </div>
        </Modal>
      )}

      {/* EDIT LABEL MODAL */}
      {editingPaper && (
        <Modal title="Edit Attempt Label" onClose={() => setEditingPaper(null)}>
          <input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            className="border w-full p-2 rounded"
          />
          <div className="flex justify-end mt-4 gap-2">
            <Button variant="ghost" onClick={() => setEditingPaper(null)}>
              Cancel
            </Button>
            <Button onClick={saveLabel}>Save</Button>
          </div>
        </Modal>
      )}

      {/* DELETE MODAL */}
      {deleteTarget && (
        <Modal title="Delete Paper" onClose={() => setDeleteTarget(null)}>
          <p className="text-sm">
            What do you want to delete for{" "}
            <strong>{deleteTarget.attempt_label}</strong>?
          </p>

          <div className="space-y-3 mt-3 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={deleteOptions.delete_pdf}
                onChange={(e) =>
                  setDeleteOptions({
                    delete_pdf: e.target.checked,
                    delete_extracted: e.target.checked,
                    delete_reconstructed: e.target.checked,
                  })
                }
              />
              Delete PDF (deletes everything)
            </label>

            <label className="flex items-center gap-2 ml-4">
              <input
                type="checkbox"
                checked={deleteOptions.delete_extracted}
                disabled={deleteOptions.delete_pdf}
                onChange={(e) =>
                  setDeleteOptions((o) => ({
                    ...o,
                    delete_extracted: e.target.checked,
                  }))
                }
              />
              Delete Extracted OCR
            </label>

            <label className="flex items-center gap-2 ml-4">
              <input
                type="checkbox"
                checked={deleteOptions.delete_reconstructed}
                disabled={deleteOptions.delete_pdf}
                onChange={(e) =>
                  setDeleteOptions((o) => ({
                    ...o,
                    delete_reconstructed: e.target.checked,
                  }))
                }
              />
              Delete Reconstructed Output
            </label>
          </div>

          <div className="flex justify-end gap-2 mt-4">
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ------------------------------------------------------
   REUSABLE MODAL COMPONENT
------------------------------------------------------- */
function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-[90%] max-w-5xl h-[90%] flex flex-col">
        <div className="p-4 border-b flex justify-between items-center">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
        <div className="flex-1 overflow-auto">{children}</div>
      </div>
    </div>
  );
}
