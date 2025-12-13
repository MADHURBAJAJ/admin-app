// DEPRECATED IMPORT WRAPPER
// -------------------------------------------
// Many modules still import from "@/lib/getHierarchy".
// The actual implementation now lives inside the
// chapter-resources module.
//
// This wrapper keeps old imports working safely.

export { getHierarchyByChapter as getHierarchy } from "@/modules/chapter-resources/services/getHierarchyByChapter";

export { getHierarchyByChapter } from "@/modules/chapter-resources/services/getHierarchyByChapter";
