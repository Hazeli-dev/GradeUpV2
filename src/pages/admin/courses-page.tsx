import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { loadXlsx } from "@/lib/xlsx-lazy";

import {
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  RefreshCw,
  Loader2,
  BookOpen,
  ArrowLeft,
  Save,
  CheckCircle2,
  Cloud,
  AlertCircle,
  FileText,
  Image as ImageIcon,
  Archive,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";

import { toast } from "sonner";
import type { JSONContent } from "@tiptap/core";

import { lazyWithReload } from "@/lib/chunk-reload";

// Panel studio hanya dipakai setelah admin membuka satu kursus.
// Editor Tiptap di dalamnya menarik chunk ±398 kB (gzip ±126 kB),
// jadi daftar kursus tidak boleh ikut mengunduhnya di awal.
const EditorCanvas = lazyWithReload(
  () => import("@/components/admin/EditorCanvas")
);
const CourseStructurePanel = lazyWithReload(
  () => import("@/components/admin/CourseStructurePanel")
);
const LessonAssessmentPanel = lazyWithReload(
  () => import("@/components/admin/LessonAssessmentPanel")
);

function StudioPanelFallback() {
  return (
    <div className="flex min-h-[160px] items-center justify-center gap-2 rounded-3xl border border-slate-200/80 bg-white/90 p-6 text-sm text-muted-foreground dark:border-slate-700/70 dark:bg-slate-900/85">
      <Loader2 className="h-5 w-5 animate-spin text-teal-600 dark:text-emerald-400" />
      Memuat panel studio…
    </div>
  );
}

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { Switch } from "@/components/ui/switch";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { PageHeader } from "@/components/shared/page-header";
import { SearchInput } from "@/components/shared/search-input";
import { FilterSelect } from "@/components/shared/filter-select";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

import {
  EmptyState,
  ErrorState,
  TableSkeleton,
} from "@/components/shared/states";

import { PublishBadge } from "@/components/admin/badges";
import { FieldError } from "@/components/auth/auth-bits";

import { LEVELS } from "@/constants";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { parseYoutubeVideoId } from "@/components/course/VideoPenjelasan";

import type { Level } from "@/types";

/* =========================================
   VISUAL DECORATION (tampilan saja, tidak interaktif)
========================================= */

const panelSurface =
  "border border-slate-200/80 bg-white/90 shadow-[0_16px_44px_-28px_rgba(15,118,110,0.35)] backdrop-blur-sm transition-colors duration-300 dark:border-slate-700/70 dark:bg-slate-900/85";

const heroPanel =
  "relative isolate overflow-hidden rounded-3xl border border-emerald-200/60 bg-gradient-to-br from-white via-emerald-50/80 to-teal-50/70 shadow-[0_24px_60px_-34px_rgba(15,118,110,0.45)] ring-1 ring-inset ring-white/60 transition-colors duration-300 dark:border-emerald-900/40 dark:from-slate-900 dark:via-emerald-950/40 dark:to-slate-900 dark:ring-white/5";

const dialogSurface =
  "border-emerald-200/60 bg-gradient-to-b from-white to-emerald-50/40 dark:border-emerald-900/50 dark:from-slate-900 dark:to-slate-900";

const insetPanel =
  "rounded-2xl border border-emerald-200/60 bg-emerald-50/40 dark:border-emerald-900/40 dark:bg-emerald-950/20";

const patternLine =
  "[--gu-line:rgba(15,118,110,0.12)] dark:[--gu-line:rgba(52,211,153,0.10)]";

function AdminStyles() {
  return (
    <style>{`
      @keyframes gu-drift {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(22px, -16px, 0) scale(1.07); }
      }
      @keyframes gu-drift-rev {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(-20px, 14px, 0) scale(1.06); }
      }
      @keyframes gu-reveal {
        from { opacity: 0; transform: translate3d(0, 12px, 0); }
        to { opacity: 1; transform: translate3d(0, 0, 0); }
      }
      .gu-drift { animation: gu-drift 22s ease-in-out infinite; }
      .gu-drift-rev { animation: gu-drift-rev 26s ease-in-out infinite; }
      .gu-reveal { animation: gu-reveal 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }

      .gu-grid {
        background-image:
          linear-gradient(to right, var(--gu-line) 1px, transparent 1px),
          linear-gradient(to bottom, var(--gu-line) 1px, transparent 1px);
        background-size: 44px 44px;
        -webkit-mask-image: radial-gradient(ellipse 80% 55% at 50% 30%, #000 20%, transparent 100%);
        mask-image: radial-gradient(ellipse 80% 55% at 50% 30%, #000 20%, transparent 100%);
      }

      @media (prefers-reduced-motion: reduce) {
        .gu-drift, .gu-drift-rev, .gu-reveal {
          animation: none !important;
        }
      }
    `}</style>
  );
}

/** Latar ambient untuk seluruh halaman. Diletakkan sebagai anak terakhir wrapper `relative isolate`. */
function AdminDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 !mt-0 overflow-hidden rounded-[2rem]"
    >
      <div
        className={`gu-grid absolute inset-0 opacity-70 ${patternLine}`}
      />
      <div className="gu-drift absolute -right-32 -top-24 h-[26rem] w-[26rem] rounded-full bg-emerald-300/30 blur-3xl dark:bg-emerald-500/10" />
      <div className="gu-drift-rev absolute -left-36 top-1/3 h-[24rem] w-[24rem] rounded-full bg-teal-300/25 blur-3xl dark:bg-teal-500/10" />
      <div className="absolute -bottom-32 right-1/4 h-[22rem] w-[22rem] rounded-full bg-emerald-200/30 blur-3xl dark:bg-emerald-600/10" />
      <div className="absolute right-[6%] top-24 h-56 w-56 rounded-full border border-emerald-300/30 dark:border-emerald-400/10" />
      <div className="absolute -left-8 bottom-32 h-32 w-32 rotate-12 rounded-[2rem] border border-teal-300/30 bg-gradient-to-br from-white/40 to-transparent dark:border-teal-400/10 dark:from-white/5" />
    </div>
  );
}

/** Dekorasi kecil di dalam panel header (butuh parent `relative isolate overflow-hidden`). */
function PanelGlow() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-300/35 blur-3xl dark:bg-emerald-500/15" />
      <div className="absolute -bottom-24 left-1/4 h-48 w-48 rounded-full bg-teal-300/30 blur-3xl dark:bg-teal-500/10" />
      <div className="absolute -right-10 -top-14 h-44 w-44 rounded-full border border-emerald-300/40 dark:border-emerald-400/10" />
      <div className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent dark:via-emerald-500/30" />
    </div>
  );
}

/* =========================================
   CONSTANTS
========================================= */

const MAX_BULK_COURSES = 500;
const MAX_EXCEL_SIZE = 10 * 1024 * 1024;

const gradients = [
  "from-teal-600 to-emerald-400",
  "from-emerald-600 to-teal-400",
  "from-green-600 to-lime-400",
  "from-cyan-600 to-emerald-400",
];

/* =========================================
   GRADE OPTIONS
========================================= */

const getGradeOptions = (level: Level): number[] => {
  const normalizedLevel = String(level).trim().toUpperCase();

  switch (normalizedLevel) {
    case "SD":
      return [1, 2, 3, 4, 5, 6];

    case "SMP":
      return [7, 8, 9];

    case "SMA":
      return [10, 11, 12];

    default:
      return [];
  }
};

/* =========================================
   EXCEL HELPERS
========================================= */

type BulkCourse = {
  rowNumber: number;
  title: string;
  description: string;
  category: string;
  level: Level;
  grade: number;
  instructor: string;
  premium: boolean;
  thumbnail: string | null;
  errors: string[];
};

const normalizeExcelText = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  return String(value).trim();
};

const parseExcelBoolean = (value: unknown): boolean => {
  if (typeof value === "boolean") return value;

  const normalized = normalizeExcelText(value).toLowerCase();

  return [
    "true",
    "1",
    "ya",
    "yes",
    "y",
    "premium",
    "aktif",
  ].includes(normalized);
};

const getExcelValue = (
  row: Record<string, unknown>,
  ...keys: string[]
): unknown => {
  for (const key of keys) {
    const value = row[key.toLowerCase().trim()];

    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ""
    ) {
      return value;
    }
  }

  return "";
};

const downloadCourseTemplate = async () => {
  const XLSX = await loadXlsx();
  const headers = [
    "title",
    "description",
    "category",
    "level",
    "grade",
    "instructor",
    "premium",
    "thumbnail",
  ];

  const sampleData = [
    [
      "Matematika Dasar Kelas 6",
      "Materi pembelajaran matematika dasar untuk siswa kelas 6.",
      "Matematika",
      "SD",
      6,
      "Tim Pengajar GradeUp",
      false,
      "https://contoh.com/thumbnail.jpg",
    ],
    [
      "Bahasa Indonesia Kelas 7",
      "Materi pembelajaran Bahasa Indonesia.",
      "Bahasa Indonesia",
      "SMP",
      7,
      "Tim Pengajar GradeUp",
      true,
      "",
    ],
  ];

  const worksheet = XLSX.utils.aoa_to_sheet([
    headers,
    ...sampleData,
  ]);

  worksheet["!cols"] = [
    { wch: 35 },
    { wch: 55 },
    { wch: 25 },
    { wch: 12 },
    { wch: 10 },
    { wch: 28 },
    { wch: 12 },
    { wch: 55 },
  ];

  const instructionRows = [
    ["PETUNJUK IMPOR KURSUS GRADEUP"],
    [""],
    ["Kolom", "Keterangan"],
    ["title", "Wajib. Judul kursus minimal 5 karakter."],
    ["description", "Opsional. Deskripsi kursus."],
    ["category", "Wajib. Nama kategori yang tersedia di GradeUp."],
    ["level", "Wajib. Isi SD, SMP, atau SMA."],
    ["grade", "Wajib. SD: 1-6, SMP: 7-9, SMA: 10-12."],
    ["instructor", "Wajib. Nama pengajar atau lembaga."],
    ["premium", "Opsional. Isi TRUE/FALSE, YA/TIDAK, atau 1/0."],
    ["thumbnail", "Opsional. URL gambar yang diawali http:// atau https://."],
    [""],
    ["PENTING"],
    ["1. Jangan mengubah nama kolom pada baris pertama."],
    ["2. Hapus contoh data sebelum memasukkan data milik sendiri."],
    ["3. Maksimal 500 kursus dalam satu file."],
    ["4. Ukuran file maksimal 10 MB."],
    ["5. Semua kursus hasil impor otomatis berstatus Draft."],
    ["6. Periksa kategori agar sesuai dengan kategori yang tersedia."],
    ["7. Simpan file dalam format .xlsx atau .xls."],
  ];

  const instructionSheet =
    XLSX.utils.aoa_to_sheet(instructionRows);

  instructionSheet["!cols"] = [
    { wch: 28 },
    { wch: 75 },
  ];

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    workbook,
    worksheet,
    "Data Kursus"
  );

  XLSX.utils.book_append_sheet(
    workbook,
    instructionSheet,
    "Petunjuk"
  );

  XLSX.writeFile(
    workbook,
    "Template_Impor_Kursus_GradeUp.xlsx"
  );
};

const parseCourseExcel = async (
  file: File,
  availableCategories: { id: string; name: string }[]
): Promise<BulkCourse[]> => {
  const [buffer, XLSX] = await Promise.all([
    file.arrayBuffer(),
    loadXlsx(),
  ]);

  const workbook = XLSX.read(buffer, {
    type: "array",
    cellDates: true,
  });

  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    throw new Error("File Excel tidak memiliki lembar data.");
  }

  const worksheet = workbook.Sheets[firstSheetName];

  const rawRows = XLSX.utils.sheet_to_json<
    Record<string, unknown>
  >(worksheet, {
    defval: "",
    raw: false,
  });

  if (rawRows.length === 0) {
    throw new Error("Tidak ada data kursus di dalam file.");
  }

  if (rawRows.length > MAX_BULK_COURSES) {
    throw new Error(
      `Maksimal ${MAX_BULK_COURSES} kursus dalam satu kali impor. File ini berisi ${rawRows.length} baris data.`
    );
  }

  const categoryNames = new Set(
    availableCategories.map((item) =>
      item.name.trim().toLowerCase()
    )
  );

  const normalizedRows = rawRows.map((row, index) => {
    const normalized: Record<string, unknown> = {};

    Object.entries(row).forEach(([key, value]) => {
      normalized[key.toLowerCase().trim()] = value;
    });

    const title = normalizeExcelText(
      getExcelValue(normalized, "title", "judul", "nama kursus")
    );

    const description = normalizeExcelText(
      getExcelValue(normalized, "description", "deskripsi")
    );

    const category = normalizeExcelText(
      getExcelValue(normalized, "category", "kategori")
    );

    const rawLevel = normalizeExcelText(
      getExcelValue(normalized, "level", "jenjang")
    ).toUpperCase();

    const rawGrade = normalizeExcelText(
      getExcelValue(normalized, "grade", "kelas")
    );

    const instructor = normalizeExcelText(
      getExcelValue(
        normalized,
        "instructor",
        "pengajar",
        "nama pengajar"
      )
    );

    const rawPremium = getExcelValue(
      normalized,
      "premium",
      "akses premium"
    );

    const thumbnailValue = normalizeExcelText(
      getExcelValue(
        normalized,
        "thumbnail",
        "thumbnail_url",
        "gambar",
        "url gambar"
      )
    );

    const errors: string[] = [];

    if (title.length < 5) {
      errors.push("Judul wajib diisi minimal 5 karakter.");
    }

    if (!category) {
      errors.push("Kategori wajib diisi.");
    } else if (
      categoryNames.size > 0 &&
      !categoryNames.has(category.toLowerCase())
    ) {
      errors.push(
        `Kategori "${category}" tidak ditemukan di GradeUp.`
      );
    }

    const validLevel = LEVELS.find(
      (item) => item.toUpperCase() === rawLevel
    );

    if (!validLevel) {
      errors.push("Jenjang harus SD, SMP, atau SMA.");
    }

    const parsedGrade = Number(rawGrade);

    if (!rawGrade || !Number.isInteger(parsedGrade)) {
      errors.push("Kelas wajib diisi dengan angka yang valid.");
    } else if (
      validLevel &&
      !getGradeOptions(validLevel as Level).includes(parsedGrade)
    ) {
      errors.push(
        `Kelas ${parsedGrade} tidak sesuai dengan jenjang ${validLevel}.`
      );
    }

    if (!instructor) {
      errors.push("Nama pengajar wajib diisi.");
    }

    if (
      thumbnailValue &&
      !/^https?:\/\/.+/i.test(thumbnailValue)
    ) {
      errors.push(
        "URL thumbnail harus diawali http:// atau https://."
      );
    }

    return {
      rowNumber: index + 2,
      title,
      description,
      category,
      level: (validLevel || "SD") as Level,
      grade: Number.isInteger(parsedGrade) ? parsedGrade : 0,
      instructor,
      premium: parseExcelBoolean(rawPremium),
      thumbnail: thumbnailValue || null,
      errors,
    };
  });

  return normalizedRows;
};

/* =========================================
   TYPES
========================================= */

interface CourseItem {
  id: string;
  title: string;
  description: string;
  category: string;
  level: Level;
  grade: number | null;
  instructor: string;
  premium: boolean;
  status: "Published" | "Draft" | "Archived";
  thumbnail?: string | null;
  created_at?: string;
}

type Draft = {
  id?: string;
  title: string;
  description: string;
  category: string;
  level: Level;
  grade: number | null;
  instructor: string;
  thumbnail: string;
  premium: boolean;
  published: boolean;
  archived: boolean;
};

type SaveStatus = "saved" | "dirty" | "saving" | "error";

type LifecycleAction = "archive" | "delete";

interface SectionData {
  id: string;
  lesson_id: string;
  title: string;
  content_json: JSONContent;
  sort_order: number;
  youtube_video_id?: string | null;
}

const emptyContent: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

const emptyDraft: Draft = {
  title: "",
  description: "",
  category: "Matematika",
  level: "SMA",
  grade: 10,
  instructor: "",
  thumbnail: "",
  premium: false,
  published: false,
  archived: false,
};

/* =========================================
   MAIN PAGE
========================================= */

export default function AdminCoursesPage() {
  const [items, setItems] = useState<CourseItem[]>([]);

  const [categories, setCategories] = useState<
    { id: string; name: string }[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;
  const [totalCount, setTotalCount] = useState(0);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});

  const [removing, setRemoving] = useState<CourseItem | null>(null);

  const [removingAction, setRemovingAction] =
    useState<LifecycleAction>("delete");

  const [lifecycleLoading, setLifecycleLoading] =
    useState(false);

  const [thumbnailPreviewError, setThumbnailPreviewError] =
    useState(false);

  /* =========================================
     BULK IMPORT STATE
  ========================================= */

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkRows, setBulkRows] = useState<BulkCourse[]>([]);
  const [bulkParsing, setBulkParsing] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);

  /* =========================================
     STUDIO STATE
  ========================================= */

  const [activeCourse, setActiveCourse] =
    useState<CourseItem | null>(null);

  const [activeModuleId, setActiveModuleId] =
    useState<string | null>(null);

  const [activeLessonId, setActiveLessonId] =
    useState<string | null>(null);

  const [activeSectionId, setActiveSectionId] =
    useState<string | null>(null);

  const [lessonTitle, setLessonTitle] = useState("");
  const [sectionTitle, setSectionTitle] = useState("");

  // ID video YouTube bagian aktif (disimpan terpisah dari autosave
  // materi lewat tombol "Simpan Video"; kosong = tidak ada video).
  const [sectionVideoId, setSectionVideoId] = useState("");
  const [savedSectionVideoId, setSavedSectionVideoId] =
    useState("");
  const [videoSaving, setVideoSaving] = useState(false);

  // ID video YouTube level pelajaran (course_lessons), untuk
  // pelajaran tanpa bagian materi seperti TKA; disimpan terpisah
  // lewat tombolnya sendiri, kosong = tidak ada video.
  const [lessonVideoId, setLessonVideoId] = useState("");
  const [savedLessonVideoId, setSavedLessonVideoId] = useState("");
  const [lessonVideoSaving, setLessonVideoSaving] = useState(false);

  const [lessonContent, setLessonContent] =
    useState<JSONContent>(emptyContent);

  const [studioLoading, setStudioLoading] = useState(false);

  const [studioError, setStudioError] =
    useState<string | null>(null);

  const [studioClosing, setStudioClosing] = useState(false);

  const [saveStatus, setSaveStatus] =
    useState<SaveStatus>("saved");

  const [dirty, setDirty] = useState(false);

  /* =========================================
     STUDIO REFS
  ========================================= */

  const saveQueueRef = useRef<Promise<void>>(
    Promise.resolve()
  );

  const lessonIdRef = useRef<string | null>(null);
  const sectionIdRef = useRef<string | null>(null);
  const moduleIdRef = useRef<string | null>(null);

  const sectionOrderRef = useRef<number>(0);

  const revisionRef = useRef(0);
  const savedRevisionRef = useRef(0);

  const contentRef = useRef<JSONContent>(emptyContent);
  const titleRef = useRef("");
  const sectionTitleRef = useRef("");

  const studioSessionRef = useRef(0);
  const loadRequestRef = useRef(0);

  const studioOpeningRef = useRef(false);
  const studioClosingRef = useRef(false);
  const switchingRef = useRef(false);

  /* =========================================
     FETCH COURSES
  ========================================= */

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedQ, category, status, levelFilter, gradeFilter]);

  // Kategori dimuat sekali (daftar kecil, dibatasi eksplisit).
  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error: catError } = await supabase
        .from("categories")
        .select("id, name")
        .order("name")
        .limit(500);
      if (!active) return;
      if (catError) {
        setError(catError.message);
      } else {
        setCategories(data ?? []);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Satu halaman kursus dengan filter + hitungan dari server.
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      let query = supabase
        .from("courses")
        .select(
          "id, title, description, category, level, grade, instructor, premium, status, thumbnail, created_at",
          { count: "exact" }
        )
        .order("created_at", { ascending: false });

      if (debouncedQ) {
        const keyword = debouncedQ.replace(/[%_\\]/g, "\\$&");
        query = query.ilike("title", `%${keyword}%`);
      }
      if (category !== "all") query = query.eq("category", category);
      if (status !== "all") query = query.eq("status", status);
      if (levelFilter !== "all") query = query.eq("level", levelFilter);
      if (gradeFilter !== "all") {
        query = query.eq("grade", Number(gradeFilter));
      }

      const from = (currentPage - 1) * pageSize;
      const { data, error: courseErr, count } = await query.range(
        from,
        from + pageSize - 1
      );

      if (courseErr) throw courseErr;

      setItems((data ?? []) as CourseItem[]);
      setTotalCount(count ?? 0);
    } catch (err: unknown) {
      console.error("Fetch courses error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data dari Supabase."
      );
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, category, status, levelFilter, gradeFilter, currentPage]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  useEffect(() => {
    if (totalCount > 0 && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalCount, totalPages]);

  /* =========================================
     BULK IMPORT HANDLERS
  ========================================= */

  const resetBulkImport = () => {
    setBulkFile(null);
    setBulkRows([]);
    setBulkParsing(false);
    setBulkSaving(false);
  };

  const handleBulkFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    event.target.value = "";

    if (!file) return;

    const extension = file.name
      .split(".")
      .pop()
      ?.toLowerCase();

    if (!["xlsx", "xls"].includes(extension || "")) {
      toast.error("Gunakan file Excel dengan format .xlsx atau .xls.");
      return;
    }

    if (file.size > MAX_EXCEL_SIZE) {
      toast.error("Ukuran file maksimal 10 MB.");
      return;
    }

    if (categories.length === 0) {
      toast.error(
        "Kategori belum tersedia. Pastikan kategori kursus sudah dimuat."
      );
      return;
    }

    setBulkFile(file);
    setBulkRows([]);
    setBulkParsing(true);

    try {
      const rows = await parseCourseExcel(file, categories);

      setBulkRows(rows);

      const validCount = rows.filter(
        (row) => row.errors.length === 0
      ).length;

      const invalidCount = rows.length - validCount;

      if (invalidCount > 0) {
        toast.warning(
          `File dibaca: ${validCount} valid dan ${invalidCount} perlu diperbaiki.`
        );
      } else {
        toast.success(
          `${validCount} data kursus siap diimpor.`
        );
      }
    } catch (err: unknown) {
      console.error("Parse course Excel error:", err);

      toast.error(
        err instanceof Error
          ? err.message
          : "Gagal membaca file Excel."
      );

      setBulkFile(null);
      setBulkRows([]);
    } finally {
      setBulkParsing(false);
    }
  };

  const validBulkRows = useMemo(
    () => bulkRows.filter((row) => row.errors.length === 0),
    [bulkRows]
  );

  const invalidBulkRows = useMemo(
    () => bulkRows.filter((row) => row.errors.length > 0),
    [bulkRows]
  );

  const saveBulkCourses = async () => {
    if (bulkSaving || validBulkRows.length === 0) return;

    setBulkSaving(true);

    try {
      const payload = validBulkRows.map((row) => ({
        title: row.title.trim(),
        description:
          row.description.trim() || "Belum ada deskripsi.",
        category: row.category,
        level: row.level,
        grade: row.grade,
        instructor: row.instructor.trim(),
        premium: row.premium,
        thumbnail: row.thumbnail,
        status: "Draft",
      }));

      const { error: insertError } = await supabase
        .from("courses")
        .insert(payload);

      if (insertError) throw insertError;

      toast.success(
        `${payload.length} kursus berhasil diimpor sebagai Draft.`
      );

      setBulkOpen(false);
      resetBulkImport();

      setStatus("Draft");
      setCategory("all");
      setLevelFilter("all");
      setGradeFilter("all");
      setQ("");

      await fetchData();
    } catch (err: unknown) {
      console.error("Bulk course import error:", err);

      toast.error(
        "Gagal mengimpor kursus: " +
          (err instanceof Error
            ? err.message
            : "Terjadi kesalahan.")
      );
    } finally {
      setBulkSaving(false);
    }
  };

  /* =========================================
     FILTER COURSES
  ========================================= */

  const filtered = items;

  /* =========================================
     CREATE / UPDATE COURSE
  ========================================= */

  const saveCourse = async () => {
    if (!draft) return;

    const validation: Record<string, string> = {};

    if (draft.title.trim().length < 5) {
      validation.title = "Judul minimal 5 karakter.";
    }

    if (!draft.instructor.trim()) {
      validation.instructor = "Nama pengajar wajib diisi.";
    }

    const validGrades = getGradeOptions(draft.level);

    if (
      draft.grade === null ||
      !validGrades.includes(draft.grade)
    ) {
      validation.grade =
        "Pilih kelas yang sesuai dengan jenjang.";
    }

    const thumbnailUrl = draft.thumbnail.trim();

    if (
      thumbnailUrl &&
      !/^https?:\/\/.+/i.test(thumbnailUrl)
    ) {
      validation.thumbnail =
        "URL gambar harus diawali http:// atau https://.";
    }

    setErrs(validation);

    if (Object.keys(validation).length > 0) return;

    setSaving(true);

    const payload = {
      title: draft.title.trim(),
      description:
        draft.description || "Belum ada deskripsi.",
      category: draft.category,
      level: draft.level,
      grade: draft.grade,
      instructor: draft.instructor.trim(),
      premium: draft.premium,
      status: draft.archived
        ? "Archived"
        : draft.published
          ? "Published"
          : "Draft",
      thumbnail: thumbnailUrl || null,
    };

    try {
      if (draft.id) {
        const { error: updateError } = await supabase
          .from("courses")
          .update(payload)
          .eq("id", draft.id);

        if (updateError) throw updateError;

        toast.success(
          draft.archived
            ? "Informasi kursus arsip berhasil diperbarui."
            : "Kursus berhasil diperbarui."
        );
      } else {
        const { error: insertError } = await supabase
          .from("courses")
          .insert([payload]);

        if (insertError) throw insertError;

        toast.success("Kursus berhasil ditambahkan.");
      }

      setDraft(null);
      setThumbnailPreviewError(false);
      await fetchData();
    } catch (err: unknown) {
      toast.error(
        "Gagal menyimpan: " +
          (err instanceof Error
            ? err.message
            : "Terjadi kesalahan")
      );
    } finally {
      setSaving(false);
    }
  };

  /* =========================================
     OPEN ADD COURSE FORM
  ========================================= */

  const openCreateForm = () => {
    setErrs({});
    setThumbnailPreviewError(false);
    setDraft({ ...emptyDraft });
  };

  /* =========================================
     OPEN EDIT COURSE FORM
  ========================================= */

  const openEditForm = (course: CourseItem) => {
    setErrs({});
    setThumbnailPreviewError(false);

    setDraft({
      id: course.id,
      title: course.title,
      description: course.description ?? "",
      category: course.category,
      level: course.level,
      grade: course.grade ?? null,
      instructor: course.instructor,
      thumbnail: course.thumbnail ?? "",
      premium: course.premium,
      published: course.status === "Published",
      archived: course.status === "Archived",
    });
  };

  /* =========================================
     ARCHIVE / DELETE COURSE
  ========================================= */

  const handleCourseLifecycle = async () => {
    if (!removing || lifecycleLoading) return;

    setLifecycleLoading(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        "manage_course_lifecycle",
        {
          p_course_id: removing.id,
          p_action: removingAction,
        }
      );

      if (rpcError) throw rpcError;

      const result = data as {
        success?: boolean;
        message?: string;
      } | null;

      if (!result?.success) {
        throw new Error(
          result?.message ||
            "Tindakan tidak berhasil dilakukan."
        );
      }

      if (removingAction === "archive") {
        toast.success(
          result.message || "Kursus berhasil diarsipkan."
        );
      } else {
        toast.success(
          result.message || "Kursus berhasil dihapus permanen."
        );
      }

      setRemoving(null);

      await fetchData();
    } catch (err: unknown) {
      console.error("Course lifecycle error:", err);

      const message =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan.";

      if (message.includes("COURSE_HAS_STUDENT_ACTIVITY")) {
        toast.error(
          "Kursus memiliki riwayat belajar siswa. Gunakan Arsipkan Kursus agar data siswa tetap aman."
        );
      } else {
        toast.error(
          "Gagal memproses kursus: " + message
        );
      }
    } finally {
      setLifecycleLoading(false);
    }
  };

  /* =========================================
     SAVE ACTIVE LESSON + SECTION
  ========================================= */

  const saveLesson = useCallback(
    async (showToast = true): Promise<boolean> => {
      if (!activeCourse) return false;

      const sessionId = studioSessionRef.current;
      const targetModuleId = moduleIdRef.current;
      const targetLessonId = lessonIdRef.current;
      const targetSectionId = sectionIdRef.current;

      const snapshotTitle = titleRef.current.trim();
      const snapshotSectionTitle =
        sectionTitleRef.current.trim();

      const snapshotRevision = revisionRef.current;

      const snapshotContent = JSON.parse(
        JSON.stringify(contentRef.current)
      ) as JSONContent;

      if (!targetModuleId) return false;

      if (!snapshotTitle) {
        setSaveStatus("dirty");

        if (showToast) {
          toast.error("Judul sesi wajib diisi.");
        }

        return false;
      }

      if (!snapshotSectionTitle && targetSectionId) {
        if (showToast) {
          toast.error("Judul bagian materi wajib diisi.");
        }

        return false;
      }

      const task = saveQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          if (studioSessionRef.current !== sessionId) {
            throw new Error(
              "Sesi editor telah berubah. Penyimpanan dibatalkan."
            );
          }

          setSaveStatus("saving");

          let currentLessonId = targetLessonId;
          let currentSectionId = targetSectionId;

          if (currentLessonId) {
            const { error: updateLessonError } =
              await supabase
                .from("course_lessons")
                .update({
                  title: snapshotTitle,
                })
                .eq("id", currentLessonId)
                .eq("module_id", targetModuleId);

            if (updateLessonError) throw updateLessonError;
          } else {
            const { data: newLesson, error: insertLessonError } =
              await supabase
                .from("course_lessons")
                .insert({
                  title: snapshotTitle,
                  content_json: snapshotContent,
                  module_id: targetModuleId,
                  description: "",
                  estimated_minutes: 10,
                  xp_reward: 10,
                  sort_order: 0,
                  is_published: false,
                })
                .select("id")
                .single();

            if (insertLessonError) throw insertLessonError;

            currentLessonId = newLesson.id;

            if (studioSessionRef.current !== sessionId) {
              throw new Error("Sesi editor telah berubah.");
            }

            lessonIdRef.current = newLesson.id;
            setActiveLessonId(newLesson.id);
          }

          if (!currentLessonId) {
            throw new Error(
              "ID sesi pembelajaran tidak ditemukan."
            );
          }

          if (!currentSectionId) {
            const { data: newSection, error: insertSectionError } =
              await supabase
                .from("lesson_sections")
                .insert({
                  lesson_id: currentLessonId,
                  title:
                    snapshotSectionTitle || "Bagian Materi 1",
                  content_json: snapshotContent,
                  sort_order: 0,
                  is_published: false,
                })
                .select("id")
                .single();

            if (insertSectionError) throw insertSectionError;

            currentSectionId = newSection.id;

            if (studioSessionRef.current !== sessionId) {
              throw new Error("Sesi editor telah berubah.");
            }

            sectionIdRef.current = newSection.id;
            sectionOrderRef.current = 0;

            setActiveSectionId(newSection.id);
          } else {
            const { error: updateSectionError } =
              await supabase
                .from("lesson_sections")
                .update({
                  title: snapshotSectionTitle,
                  content_json: snapshotContent,
                })
                .eq("id", currentSectionId)
                .eq("lesson_id", currentLessonId);

            if (updateSectionError) throw updateSectionError;
          }

          if (sectionOrderRef.current === 0) {
            const { error: legacyUpdateError } =
              await supabase
                .from("course_lessons")
                .update({
                  content_json: snapshotContent,
                })
                .eq("id", currentLessonId)
                .eq("module_id", targetModuleId);

            if (legacyUpdateError) throw legacyUpdateError;
          }

          savedRevisionRef.current = Math.max(
            savedRevisionRef.current,
            snapshotRevision
          );

          if (studioSessionRef.current !== sessionId) {
            return;
          }

          if (revisionRef.current === snapshotRevision) {
            setDirty(false);
            setSaveStatus("saved");
          } else {
            setDirty(true);
            setSaveStatus("dirty");
          }
        });

      saveQueueRef.current = task;

      try {
        await task;

        return (
          studioSessionRef.current === sessionId &&
          savedRevisionRef.current === revisionRef.current
        );
      } catch (err: unknown) {
        console.error("Save lesson error:", err);

        if (studioSessionRef.current === sessionId) {
          setSaveStatus("error");
          setDirty(true);
        }

        if (showToast) {
          toast.error(
            "Gagal menyimpan materi: " +
              (err instanceof Error
                ? err.message
                : "Terjadi kesalahan")
          );
        }

        return false;
      }
    },
    [activeCourse]
  );

  /* =========================================
     SAVE SECTION VIDEO (terpisah dari autosave materi)
  ========================================= */

  const handleSaveSectionVideo = async () => {
    if (!activeSectionId || !activeLessonId || videoSaving) return;

    const trimmed = sectionVideoId.trim();
    const parsed = trimmed ? parseYoutubeVideoId(trimmed) : null;

    if (trimmed && !parsed) {
      toast.error(
        "ID/tautan video YouTube tidak dikenali. Tempel ID 11 karakter atau tautan videonya."
      );
      return;
    }

    setVideoSaving(true);
    try {
      const { error } = await supabase
        .from("lesson_sections")
        .update({ youtube_video_id: parsed })
        .eq("id", activeSectionId)
        .eq("lesson_id", activeLessonId);

      if (error) throw error;

      setSectionVideoId(parsed ?? "");
      setSavedSectionVideoId(parsed ?? "");
      toast.success(
        parsed
          ? "Video Penjelasan bagian ini tersimpan."
          : "Video Penjelasan bagian ini dikosongkan."
      );
    } catch (err: unknown) {
      console.error("Save section video error:", err);
      toast.error(
        "Gagal menyimpan video: " +
          (err instanceof Error ? err.message : "Terjadi kesalahan")
      );
    } finally {
      setVideoSaving(false);
    }
  };

  /* =========================================
     SAVE LESSON VIDEO (level pelajaran)
  ========================================= */

  const handleSaveLessonVideo = async () => {
    if (!activeLessonId || !activeModuleId || lessonVideoSaving) return;

    const trimmed = lessonVideoId.trim();
    const parsed = trimmed ? parseYoutubeVideoId(trimmed) : null;

    if (trimmed && !parsed) {
      toast.error(
        "ID/tautan video YouTube tidak dikenali. Tempel ID 11 karakter atau tautan videonya."
      );
      return;
    }

    setLessonVideoSaving(true);
    try {
      const { error } = await supabase
        .from("course_lessons")
        .update({ youtube_video_id: parsed })
        .eq("id", activeLessonId)
        .eq("module_id", activeModuleId);

      if (error) throw error;

      setLessonVideoId(parsed ?? "");
      setSavedLessonVideoId(parsed ?? "");
      toast.success(
        parsed
          ? "Video Penjelasan pelajaran ini tersimpan."
          : "Video Penjelasan pelajaran ini dikosongkan."
      );
    } catch (err: unknown) {
      console.error("Save lesson video error:", err);
      toast.error(
        "Gagal menyimpan video: " +
          (err instanceof Error ? err.message : "Terjadi kesalahan")
      );
    } finally {
      setLessonVideoSaving(false);
    }
  };

  /* =========================================
     LOAD SECTION
  ========================================= */

  const loadSection = useCallback(
    async (sectionId: string, lessonId: string) => {
      const requestId = ++loadRequestRef.current;

      setStudioLoading(true);
      setStudioError(null);

      try {
        const { data, error: sectionError } =
          await supabase
            .from("lesson_sections")
            .select(
              "id, lesson_id, title, content_json, sort_order, youtube_video_id"
            )
            .eq("id", sectionId)
            .eq("lesson_id", lessonId)
            .single();

        if (sectionError) throw sectionError;

        if (requestId !== loadRequestRef.current) return;

        if (lessonIdRef.current !== lessonId) {
          throw new Error(
            "Sesi pembelajaran berubah saat memuat bagian."
          );
        }

        const section = data as SectionData;

        studioSessionRef.current += 1;

        sectionIdRef.current = section.id;
        sectionOrderRef.current = section.sort_order;

        sectionTitleRef.current = section.title;

        contentRef.current =
          (section.content_json as JSONContent | null) ??
          emptyContent;

        revisionRef.current = 0;
        savedRevisionRef.current = 0;

        setActiveSectionId(section.id);
        setSectionTitle(section.title);
        setSectionVideoId(section.youtube_video_id ?? "");
        setSavedSectionVideoId(section.youtube_video_id ?? "");
        setLessonContent(contentRef.current);

        setDirty(false);
        setSaveStatus("saved");
      } catch (err: unknown) {
        console.error("Load section error:", err);

        const message =
          err instanceof Error
            ? err.message
            : "Gagal memuat bagian materi.";

        setStudioError(message);
        toast.error(message);
      } finally {
        if (requestId === loadRequestRef.current) {
          setStudioLoading(false);
        }
      }
    },
    []
  );

  /* =========================================
     LOAD LESSON
  ========================================= */

  const loadLesson = useCallback(
    async (lessonId: string, moduleId: string) => {
      if (studioClosingRef.current) return;

      const requestId = ++loadRequestRef.current;

      setStudioLoading(true);
      setStudioError(null);

      try {
        const { data: lesson, error: lessonError } =
          await supabase
            .from("course_lessons")
            .select("id, module_id, title, content_json, youtube_video_id")
            .eq("id", lessonId)
            .eq("module_id", moduleId)
            .single();

        if (lessonError) throw lessonError;

        if (requestId !== loadRequestRef.current) return;

        let section: SectionData | null = null;

        const { data: sectionData, error: sectionError } =
          await supabase
            .from("lesson_sections")
            .select(
              "id, lesson_id, title, content_json, sort_order, youtube_video_id"
            )
            .eq("lesson_id", lessonId)
            .order("sort_order", { ascending: true })
            .limit(1);

        if (sectionError) throw sectionError;

        if (sectionData && sectionData.length > 0) {
          section = sectionData[0] as SectionData;
        }
        // Pelajaran tanpa bagian (mis. TKA, isi di content_json
        // pelajaran) TIDAK dibuatkan lesson_sections salinan hanya
        // karena dibuka di studio; admin tetap bisa mengisi video
        // level pelajaran dari kartu yang tampil.

        if (requestId !== loadRequestRef.current) return;

        const content =
          (section?.content_json as JSONContent | null) ??
          (lesson.content_json as JSONContent | null) ??
          emptyContent;

        studioSessionRef.current += 1;

        moduleIdRef.current = moduleId;
        lessonIdRef.current = lesson.id;
        sectionIdRef.current = section?.id ?? null;

        sectionOrderRef.current = section?.sort_order ?? 0;

        titleRef.current = lesson.title;

        sectionTitleRef.current =
          section?.title ?? "Bagian Materi 1";

        contentRef.current = content;

        revisionRef.current = 0;
        savedRevisionRef.current = 0;

        setActiveModuleId(moduleId);
        setActiveLessonId(lesson.id);
        setActiveSectionId(section?.id ?? null);

        setLessonTitle(lesson.title);
        setSectionTitle(sectionTitleRef.current);
        setSectionVideoId(section?.youtube_video_id ?? "");
        setSavedSectionVideoId(section?.youtube_video_id ?? "");
        setLessonVideoId(lesson.youtube_video_id ?? "");
        setSavedLessonVideoId(lesson.youtube_video_id ?? "");
        setLessonContent(content);

        setDirty(false);
        setSaveStatus("saved");
      } catch (err: unknown) {
        console.error("Load lesson error:", err);

        const message =
          err instanceof Error
            ? err.message
            : "Gagal memuat sesi pembelajaran.";

        setStudioError(message);
        toast.error(message);
      } finally {
        if (requestId === loadRequestRef.current) {
          setStudioLoading(false);
        }
      }
    },
    []
  );

  /* =========================================
     SAVE BEFORE SWITCHING
  ========================================= */

  const ensureCurrentSaved = useCallback(
    async (): Promise<boolean> => {
      if (
        !dirty &&
        savedRevisionRef.current === revisionRef.current
      ) {
        await saveQueueRef.current.catch(() => undefined);

        return (
          savedRevisionRef.current === revisionRef.current
        );
      }

      const success = await saveLesson(true);

      await saveQueueRef.current.catch(() => undefined);

      return (
        success &&
        savedRevisionRef.current === revisionRef.current
      );
    },
    [dirty, saveLesson]
  );

  /* =========================================
     CHANGE SECTION
  ========================================= */

  const handleSectionSelect = useCallback(
    async (sectionId: string) => {
      if (sectionId === sectionIdRef.current) return;

      if (
        studioClosingRef.current ||
        studioLoading ||
        switchingRef.current ||
        !lessonIdRef.current
      ) {
        return;
      }

      switchingRef.current = true;

      const targetLessonId = lessonIdRef.current;

      try {
        const success = await ensureCurrentSaved();

        if (!success) {
          toast.error(
            "Bagian materi tidak berpindah karena perubahan belum tersimpan."
          );

          return;
        }

        if (
          studioClosingRef.current ||
          lessonIdRef.current !== targetLessonId
        ) {
          return;
        }

        await loadSection(sectionId, targetLessonId);
      } finally {
        switchingRef.current = false;
      }
    },
    [
      studioLoading,
      ensureCurrentSaved,
      loadSection,
    ]
  );

  /* =========================================
     CHANGE LESSON
  ========================================= */

  const handleLessonSelect = useCallback(
    async (lessonId: string) => {
      if (lessonId === lessonIdRef.current) return;

      if (
        studioClosingRef.current ||
        studioLoading ||
        switchingRef.current
      ) {
        return;
      }

      switchingRef.current = true;

      try {
        const success = await ensureCurrentSaved();

        if (!success) {
          toast.error(
            "Sesi tidak berpindah karena perubahan sebelumnya belum tersimpan."
          );

          return;
        }

        const targetModuleId = moduleIdRef.current;

        if (!targetModuleId) return;

        await loadLesson(lessonId, targetModuleId);
      } finally {
        switchingRef.current = false;
      }
    },
    [studioLoading, ensureCurrentSaved, loadLesson]
  );

  /* =========================================
     CHANGE MODULE
  ========================================= */

  const handleModuleChange = useCallback(
    async (moduleId: string) => {
      if (moduleId === moduleIdRef.current) return;

      if (
        studioClosingRef.current ||
        studioLoading ||
        switchingRef.current
      ) {
        return;
      }

      switchingRef.current = true;

      try {
        const success = await ensureCurrentSaved();

        if (!success) {
          toast.error(
            "Modul tidak berpindah karena materi belum tersimpan."
          );

          return;
        }

        const requestId = ++loadRequestRef.current;

        setStudioLoading(true);
        setStudioError(null);

        try {
          const { data: lessons, error: lessonsError } =
            await supabase
              .from("course_lessons")
              .select(
                "id, module_id, title, content_json"
              )
              .eq("module_id", moduleId)
              .order("sort_order", { ascending: true })
              .limit(500);

          if (lessonsError) throw lessonsError;

          if (requestId !== loadRequestRef.current) return;

          if (!lessons || lessons.length === 0) {
            studioSessionRef.current += 1;

            moduleIdRef.current = moduleId;
            lessonIdRef.current = null;
            sectionIdRef.current = null;

            sectionOrderRef.current = 0;

            titleRef.current = "";
            sectionTitleRef.current = "";
            contentRef.current = emptyContent;

            revisionRef.current = 0;
            savedRevisionRef.current = 0;

            setActiveModuleId(moduleId);
            setActiveLessonId(null);
            setActiveSectionId(null);

            setLessonTitle("");
            setSectionTitle("");
            setSectionVideoId("");
            setSavedSectionVideoId("");
            setLessonContent(emptyContent);

            setDirty(false);
            setSaveStatus("saved");

            return;
          }

          await loadLesson(lessons[0].id, moduleId);
        } catch (err: unknown) {
          console.error("Change module error:", err);

          const message =
            err instanceof Error
              ? err.message
              : "Gagal membuka modul.";

          setStudioError(message);
          toast.error(message);
        } finally {
          if (requestId === loadRequestRef.current) {
            setStudioLoading(false);
          }
        }
      } finally {
        switchingRef.current = false;
      }
    },
    [studioLoading, ensureCurrentSaved, loadLesson]
  );

  /* =========================================
     OPEN GRADEUP STUDIO
  ========================================= */

  const openStudio = useCallback(
    async (course: CourseItem) => {
      if (
        studioOpeningRef.current ||
        studioClosingRef.current
      ) {
        return;
      }

      studioOpeningRef.current = true;

      const requestId = ++loadRequestRef.current;

      setStudioLoading(true);
      setStudioError(null);

      try {
        let moduleId: string | null = null;

        const { data: modules, error: moduleError } =
          await supabase
            .from("course_modules")
            .select("id, title, sort_order")
            .eq("course_id", course.id)
            .order("sort_order", { ascending: true })
            .limit(1);

        if (moduleError) throw moduleError;

        if (modules && modules.length > 0) {
          moduleId = modules[0].id;
        } else {
          const {
            data: newModule,
            error: createModuleError,
          } = await supabase
            .from("course_modules")
            .insert({
              course_id: course.id,
              title: "Materi Utama",
              description: "Modul utama pembelajaran.",
              sort_order: 0,
              is_published: false,
            })
            .select("id")
            .single();

          if (createModuleError) throw createModuleError;

          moduleId = newModule.id;

          toast.success("Modul Materi Utama berhasil dibuat.");
        }

        if (requestId !== loadRequestRef.current) return;

        if (!moduleId) {
          throw new Error(
            "Modul pembelajaran tidak ditemukan."
          );
        }

        setActiveCourse(course);
        setActiveModuleId(moduleId);

        moduleIdRef.current = moduleId;

        const { data: lessons, error: lessonError } =
          await supabase
            .from("course_lessons")
            .select(
              "id, module_id, title, content_json"
            )
            .eq("module_id", moduleId)
            .order("sort_order", { ascending: true })
            .limit(1);

        if (lessonError) throw lessonError;

        if (requestId !== loadRequestRef.current) return;

        if (lessons && lessons.length > 0) {
          await loadLesson(lessons[0].id, moduleId);
        } else {
          studioSessionRef.current += 1;

          lessonIdRef.current = null;
          sectionIdRef.current = null;

          sectionOrderRef.current = 0;

          titleRef.current = "";
          sectionTitleRef.current = "";
          contentRef.current = emptyContent;

          revisionRef.current = 0;
          savedRevisionRef.current = 0;

          setActiveLessonId(null);
          setActiveSectionId(null);

          setLessonTitle("");
          setSectionTitle("");
            setSectionVideoId("");
            setSavedSectionVideoId("");
          setLessonContent(emptyContent);

          setDirty(false);
          setSaveStatus("saved");
        }
      } catch (err: unknown) {
        console.error("Open GradeUp Studio error:", err);

        const message =
          err instanceof Error
            ? err.message
            : "Gagal membuka editor.";

        setStudioError(message);
        toast.error(message);
      } finally {
        studioOpeningRef.current = false;

        if (requestId === loadRequestRef.current) {
          setStudioLoading(false);
        }
      }
    },
    [loadLesson]
  );

  /* =========================================
     UPDATE DOCUMENT CONTENT
  ========================================= */

  const handleContentChange = useCallback(
    (content: JSONContent) => {
      if (
        studioClosingRef.current ||
        studioLoading
      ) {
        return;
      }

      contentRef.current = content;

      revisionRef.current += 1;

      setLessonContent(content);
      setDirty(true);
      setSaveStatus("dirty");
    },
    [studioLoading]
  );

  const handleTitleChange = useCallback(
    (value: string) => {
      if (studioClosingRef.current) return;

      titleRef.current = value;

      revisionRef.current += 1;

      setLessonTitle(value);
      setDirty(true);
      setSaveStatus("dirty");
    },
    []
  );

  const handleSectionTitleChange = useCallback(
    (value: string) => {
      if (studioClosingRef.current) return;

      sectionTitleRef.current = value;

      revisionRef.current += 1;

      setSectionTitle(value);
      setDirty(true);
      setSaveStatus("dirty");
    },
    []
  );

  /* =========================================
     SECTION TITLE SYNC FROM STRUCTURE PANEL
  ========================================= */

  const handlePanelSectionTitleChange = useCallback(
    (sectionId: string, title: string) => {
      if (sectionId !== sectionIdRef.current) return;

      if (studioClosingRef.current) return;

      sectionTitleRef.current = title;

      revisionRef.current += 1;

      setSectionTitle(title);
      setDirty(true);
      setSaveStatus("dirty");
    },
    []
  );

  /* =========================================
     AUTOSAVE
  ========================================= */

  useEffect(() => {
    if (
      !activeCourse ||
      !activeModuleId ||
      !activeLessonId ||
      !activeSectionId ||
      !dirty ||
      !lessonTitle.trim() ||
      !sectionTitle.trim() ||
      studioLoading ||
      studioClosing
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      void saveLesson(false);
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [
    activeCourse,
    activeModuleId,
    activeLessonId,
    activeSectionId,
    dirty,
    lessonContent,
    lessonTitle,
    sectionTitle,
    studioLoading,
    studioClosing,
    saveLesson,
  ]);

  /* =========================================
     MANUAL SAVE
  ========================================= */

  const handleManualSave = useCallback(async () => {
    const success = await saveLesson(true);

    if (success) {
      toast.success("Materi berhasil disimpan.");
    }
  }, [saveLesson]);

  /* =========================================
     BACK TO COURSE LIST
  ========================================= */

  const closeStudio = async () => {
    if (studioClosingRef.current) return;

    studioClosingRef.current = true;
    setStudioClosing(true);

    try {
      await saveQueueRef.current.catch(() => undefined);

      let attempts = 0;
      const maxAttempts = 5;

      while (
        savedRevisionRef.current !== revisionRef.current &&
        attempts < maxAttempts
      ) {
        const previousSavedRevision =
          savedRevisionRef.current;

        const success = await saveLesson(true);

        await saveQueueRef.current.catch(() => undefined);

        attempts += 1;

        if (
          !success &&
          savedRevisionRef.current === previousSavedRevision
        ) {
          toast.error(
            "Editor tetap terbuka karena materi belum berhasil disimpan."
          );

          return;
        }
      }

      if (
        savedRevisionRef.current !== revisionRef.current
      ) {
        toast.error(
          "Masih ada perubahan yang belum tersimpan."
        );

        setDirty(true);
        setSaveStatus("dirty");

        return;
      }

      studioSessionRef.current += 1;
      loadRequestRef.current += 1;

      setActiveCourse(null);
      setActiveModuleId(null);
      setActiveLessonId(null);
      setActiveSectionId(null);

      setLessonTitle("");
      setSectionTitle("");
            setSectionVideoId("");
            setSavedSectionVideoId("");
      setLessonContent(emptyContent);

      lessonIdRef.current = null;
      sectionIdRef.current = null;
      moduleIdRef.current = null;

      sectionOrderRef.current = 0;

      contentRef.current = emptyContent;
      titleRef.current = "";
      sectionTitleRef.current = "";

      revisionRef.current = 0;
      savedRevisionRef.current = 0;

      setDirty(false);
      setSaveStatus("saved");
      setStudioError(null);
    } catch (err: unknown) {
      console.error("Close Studio error:", err);

      toast.error(
        "Editor tidak dapat ditutup: " +
          (err instanceof Error
            ? err.message
            : "Terjadi kesalahan")
      );
    } finally {
      studioClosingRef.current = false;
      setStudioClosing(false);
    }
  };

  /* =========================================
     SAVE STATUS
  ========================================= */

  const renderSaveStatus = () => {
    if (saveStatus === "saving") {
      return (
        <span className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Menyimpan...
        </span>
      );
    }

    if (saveStatus === "error") {
      return (
        <span className="flex items-center gap-2 text-destructive">
          <AlertCircle className="h-4 w-4" />
          Gagal menyimpan
        </span>
      );
    }

    if (saveStatus === "dirty") {
      return (
        <span className="flex items-center gap-2 text-muted-foreground">
          <Cloud className="h-4 w-4" />
          Perubahan belum disimpan
        </span>
      );
    }

    return (
      <span className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
        <CheckCircle2 className="h-4 w-4" />
        Tersimpan
      </span>
    );
  };

  /* =========================================
     STUDIO VIEW
  ========================================= */

  if (activeCourse) {
    return (
      <div className="relative isolate space-y-5">
        <AdminStyles />

        <div
          className={cn(
            heroPanel,
            "gu-reveal flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
          )}
        >
          <PanelGlow />

          <div className="flex min-w-0 items-start gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={() => void closeStudio()}
              disabled={studioClosing}
              aria-label="Kembali ke daftar kursus"
              className="rounded-xl border-slate-300 bg-white/80 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/80 dark:hover:border-teal-700 dark:hover:bg-slate-800"
            >
              {studioClosing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowLeft className="h-4 w-4" />
              )}
            </Button>

            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-teal-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                GradeUp Studio
              </p>

              <h2 className="mt-1 truncate text-lg font-extrabold tracking-tight text-slate-950 dark:text-white">
                {activeCourse.title}
              </h2>

              <p className="text-xs text-muted-foreground">
                Susun modul, sesi, materi, dan evaluasi pembelajaran
              </p>

              {activeCourse.status === "Archived" && (
                <Badge variant="muted" className="mt-2">
                  Kursus Diarsipkan
                </Badge>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-full border border-emerald-200/60 bg-white/70 px-3 py-1.5 text-xs backdrop-blur dark:border-emerald-900/40 dark:bg-slate-900/60">
              {renderSaveStatus()}
            </div>

            <Button
              onClick={() => void handleManualSave()}
              disabled={
                saveStatus === "saving" ||
                studioClosing ||
                studioLoading ||
                !activeLessonId ||
                !activeSectionId ||
                !lessonTitle.trim() ||
                !sectionTitle.trim()
              }
              className="gap-2 rounded-xl bg-teal-700 font-bold text-white shadow-lg shadow-teal-700/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {saveStatus === "saving" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Simpan
            </Button>
          </div>
        </div>

        {studioError && (
          <Card className="flex items-start gap-3 rounded-2xl border-destructive/30 bg-white/90 p-4 backdrop-blur-sm dark:bg-slate-900/85">
            <AlertCircle className="mt-0.5 h-5 w-5 text-destructive" />

            <div className="min-w-0">
              <p className="text-sm font-semibold">
                Terjadi kesalahan
              </p>

              <p className="text-sm text-muted-foreground">
                {studioError}
              </p>
            </div>
          </Card>
        )}

        <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="min-w-0">
            <Suspense fallback={<StudioPanelFallback />}>
              <CourseStructurePanel
              courseId={activeCourse.id}
              activeModuleId={activeModuleId}
              activeLessonId={activeLessonId}
              activeSectionId={activeSectionId}
              onModuleChange={(moduleId) => {
                void handleModuleChange(moduleId);
              }}
              onLessonSelect={(lessonId) => {
                void handleLessonSelect(lessonId);
              }}
              onSectionSelect={(sectionId) => {
                void handleSectionSelect(sectionId);
              }}
                onSectionTitleChange={handlePanelSectionTitleChange}
              />
            </Suspense>
          </div>

          <div className="min-w-0 space-y-4">
            {studioLoading ? (
              <Card
                className={cn(
                  panelSurface,
                  "flex min-h-[300px] flex-col items-center justify-center gap-3 rounded-3xl p-6"
                )}
              >
                <Loader2 className="h-8 w-8 animate-spin text-teal-600 dark:text-emerald-400" />

                <p className="text-sm text-muted-foreground">
                  Memuat materi pembelajaran...
                </p>
              </Card>
            ) : !activeLessonId ? (
              <Card
                className={cn(
                  panelSurface,
                  "flex min-h-[300px] flex-col items-center justify-center rounded-3xl p-6 text-center"
                )}
              >
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <BookOpen className="h-7 w-7" />
                </div>

                <h3 className="font-semibold">
                  Belum ada sesi pembelajaran
                </h3>

                <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                  Pilih modul di panel sebelah kiri, kemudian tambahkan
                  sesi pembelajaran untuk mulai menulis materi.
                </p>
              </Card>
            ) : !activeSectionId ? (
              <Card
                className={cn(
                  panelSurface,
                  "space-y-4 rounded-3xl p-4 sm:p-5"
                )}
              >
                <div>
                  <h3 className="font-semibold">{lessonTitle}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Pelajaran ini belum punya bagian materi. Video
                    penjelasan level pelajaran tetap bisa diisi di
                    bawah ini tanpa membuat bagian salinan. Untuk
                    menulis teks per bagian, tambahkan bagian materi
                    melalui panel Struktur Pembelajaran di sebelah
                    kiri.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="lesson-video-id">
                    Video Penjelasan Pelajaran (YouTube, opsional)
                  </Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="lesson-video-id"
                      value={lessonVideoId}
                      onChange={(event) =>
                        setLessonVideoId(event.target.value)
                      }
                      disabled={studioClosing || lessonVideoSaving}
                      placeholder="Tempel ID video atau tautan YouTube; kosongkan untuk menghapus"
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void handleSaveLessonVideo()}
                      disabled={
                        studioClosing ||
                        lessonVideoSaving ||
                        lessonVideoId.trim() === savedLessonVideoId
                      }
                      className="gap-2 rounded-xl"
                    >
                      {lessonVideoSaving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      Simpan Video Pelajaran
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Video tampil di atas materi pelajaran ini untuk
                    siswa yang berhak. Kosong berarti tidak ada blok
                    video. Gunakan video berstatus Tidak Terdaftar
                    (Unlisted).
                  </p>
                </div>
              </Card>
            ) : (
              <>
                <Card
                  className={cn(
                    panelSurface,
                    "space-y-4 rounded-3xl p-4 sm:p-5"
                  )}
                >
                  <div className="space-y-2">
                    <Label htmlFor="lesson-title">
                      Judul Sesi Pembelajaran
                    </Label>

                    <Input
                      id="lesson-title"
                      value={lessonTitle}
                      onChange={(event) =>
                        handleTitleChange(event.target.value)
                      }
                      disabled={studioClosing}
                      placeholder="Masukkan judul sesi..."
                      className="text-base font-semibold"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="section-title">
                      Judul Bagian Materi
                    </Label>

                    <Input
                      id="section-title"
                      value={sectionTitle}
                      onChange={(event) =>
                        handleSectionTitleChange(event.target.value)
                      }
                      disabled={studioClosing}
                      placeholder="Masukkan judul bagian materi..."
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="lesson-video-id">
                      Video Penjelasan Pelajaran (YouTube, opsional)
                    </Label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        id="lesson-video-id"
                        value={lessonVideoId}
                        onChange={(event) =>
                          setLessonVideoId(event.target.value)
                        }
                        disabled={studioClosing || lessonVideoSaving}
                        placeholder="Tempel ID video atau tautan YouTube; kosongkan untuk menghapus"
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void handleSaveLessonVideo()}
                        disabled={
                          studioClosing ||
                          lessonVideoSaving ||
                          lessonVideoId.trim() === savedLessonVideoId
                        }
                        className="gap-2 rounded-xl"
                      >
                        {lessonVideoSaving ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        Simpan Video Pelajaran
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Satu video per pelajaran, tampil di atas materi
                      bagian pertama untuk siswa yang berhak.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="section-video-id">
                      Video Penjelasan (YouTube, opsional)
                    </Label>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        id="section-video-id"
                        value={sectionVideoId}
                        onChange={(event) =>
                          setSectionVideoId(event.target.value)
                        }
                        disabled={studioClosing || videoSaving}
                        placeholder="Tempel ID video atau tautan YouTube; kosongkan untuk menghapus"
                        className="flex-1"
                      />

                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void handleSaveSectionVideo()}
                        disabled={
                          studioClosing ||
                          videoSaving ||
                          sectionVideoId.trim() ===
                            savedSectionVideoId
                        }
                        className="gap-2 rounded-xl"
                      >
                        {videoSaving ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        Simpan Video
                      </Button>
                    </div>

                    <p className="text-xs text-muted-foreground">
                      Video tampil di atas teks bagian materi ini untuk
                      siswa yang berhak. Kosong berarti tidak ada blok
                      video. Gunakan video berstatus Tidak Terdaftar
                      (Unlisted).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="outline">
                      {activeCourse.category}
                    </Badge>

                    <Badge variant="outline">
                      {activeCourse.level}
                    </Badge>

                    <Badge variant="outline">
                      {activeCourse.grade !== null
                        ? `Kelas ${activeCourse.grade}`
                        : "Kelas belum diatur"}
                    </Badge>

                    <Badge variant="outline">
                      Bagian Materi
                    </Badge>
                  </div>
                </Card>

                <div
                  className={
                    studioClosing
                      ? "pointer-events-none opacity-70"
                      : ""
                  }
                >
                  <Suspense fallback={<StudioPanelFallback />}>
                    <EditorCanvas
                      key={`${activeLessonId}-${activeSectionId}`}
                      initialContent={lessonContent}
                      onChange={handleContentChange}
                    />
                  </Suspense>
                </div>

                <div
                  className={cn(
                    panelSurface,
                    "flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
                  )}
                >
                  <div className="text-sm text-muted-foreground">
                    Materi otomatis disimpan setelah 1,5 detik.
                  </div>

                  <Button
                    onClick={() => void handleManualSave()}
                    disabled={
                      saveStatus === "saving" ||
                      studioClosing ||
                      studioLoading ||
                      !lessonTitle.trim() ||
                      !sectionTitle.trim()
                    }
                    className="gap-2 rounded-xl bg-teal-700 font-bold text-white transition-colors duration-300 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                  >
                    {saveStatus === "saving" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Simpan Materi
                  </Button>
                </div>

                <div className="pt-2">
                  <Suspense fallback={<StudioPanelFallback />}>
                    <LessonAssessmentPanel
                      key={`${activeLessonId}-${activeSectionId}`}
                      lessonId={activeLessonId}
                      sectionId={activeSectionId}
                      sectionTitle={sectionTitle}
                    />
                  </Suspense>
                </div>
              </>
            )}
          </div>
        </div>

        <AdminDecor />
      </div>
    );
  }

  /* =========================================
     COURSE LIST VIEW
  ========================================= */

  return (
    <div className="relative isolate space-y-6">
      <AdminStyles />

      <div className={cn(heroPanel, "gu-reveal p-4 sm:p-6")}>
        <PanelGlow />

        <PageHeader
          title="Manajemen Materi"
          description="Tambah, ubah, dan kelola kursus serta materi pembelajaran GradeUp."
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => void fetchData()}
                disabled={loading || studioLoading || lifecycleLoading}
                className="gap-2 rounded-xl border-slate-300 bg-white/80 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/80 dark:hover:border-teal-700 dark:hover:bg-slate-800"
              >
                <RefreshCw
                  className={`h-4 w-4 ${
                    loading ? "animate-spin" : ""
                  }`}
                />
                Refresh
              </Button>

              <Button
                variant="outline"
                onClick={() =>
                  void downloadCourseTemplate().catch(() =>
                    toast.error("Gagal memuat modul Excel. Periksa koneksi lalu coba lagi.")
                  )
                }
                disabled={studioLoading || lifecycleLoading}
                className="gap-2 rounded-xl border-slate-300 bg-white/80 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/80 dark:hover:border-teal-700 dark:hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                Download Template
              </Button>

              <Button
                variant="outline"
                onClick={() => {
                  resetBulkImport();
                  setBulkOpen(true);
                }}
                disabled={
                  studioLoading ||
                  lifecycleLoading ||
                  categories.length === 0
                }
                className="gap-2 rounded-xl border-slate-300 bg-white/80 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/80 dark:hover:border-teal-700 dark:hover:bg-slate-800"
              >
                <Upload className="h-4 w-4" />
                Impor Massal
              </Button>

              <Button
                onClick={openCreateForm}
                disabled={studioLoading || lifecycleLoading}
                className="rounded-xl bg-teal-700 font-bold text-white shadow-lg shadow-teal-700/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                <Plus className="mr-1 h-4 w-4" />
                Tambah Materi
              </Button>
            </div>
          }
        />
      </div>

      {studioLoading && (
        <Card
          className={cn(
            panelSurface,
            "flex items-center gap-3 rounded-2xl p-4"
          )}
        >
          <Loader2 className="h-5 w-5 animate-spin text-teal-600 dark:text-emerald-400" />

          <div>
            <p className="text-sm font-semibold">
              Menyiapkan GradeUp Studio
            </p>

            <p className="text-xs text-muted-foreground">
              Memuat kursus dan materi dari Supabase...
            </p>
          </div>
        </Card>
      )}

      <div
        className={cn(
          panelSurface,
          "flex flex-col gap-3 rounded-2xl p-3 sm:flex-row sm:flex-wrap sm:p-4"
        )}
      >
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="Cari materi..."
          className="flex-1"
        />

        <FilterSelect
          value={category}
          onChange={setCategory}
          options={categories.map((c) => c.name)}
          allLabel="Semua kategori"
        />

        <FilterSelect
          value={levelFilter}
          onChange={(value) => {
            setLevelFilter(value);
            setGradeFilter("all");
          }}
          options={[...LEVELS]}
          allLabel="Semua jenjang"
        />

        <FilterSelect
          value={gradeFilter}
          onChange={setGradeFilter}
          options={
            levelFilter === "all"
              ? []
              : getGradeOptions(levelFilter as Level).map(String)
          }
          allLabel={
            levelFilter === "all"
              ? "Pilih jenjang dahulu"
              : "Semua kelas"
          }
        />

        <FilterSelect
          value={status}
          onChange={setStatus}
          options={["Published", "Draft", "Archived"]}
          allLabel="Semua status"
        />
      </div>

      <Card
        className={cn(
          panelSurface,
          "overflow-hidden rounded-3xl ring-1 ring-emerald-900/[0.04] dark:ring-white/5"
        )}
      >
        {loading ? (
          <TableSkeleton />
        ) : error ? (
          <div className="p-4">
            <ErrorState
              message={error}
              onRetry={() => void fetchData()}
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-4">
            <EmptyState title="Materi tidak ditemukan" />
          </div>
        ) : (
          <Table>
            <TableHeader className="bg-emerald-50/70 dark:bg-slate-800/60">
              <TableRow>
                <TableHead>Kursus</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead>Jenjang</TableHead>
                <TableHead>Kelas</TableHead>
                <TableHead>Akses</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">
                  Aksi
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {filtered.map((c) => (
                <TableRow
                  key={c.id}
                  className="transition-colors duration-200 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30"
                >
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          "relative h-12 w-20 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br shadow-sm ring-1 ring-emerald-900/10 dark:ring-white/10",
                          gradients[0]
                        )}
                      >
                        {c.thumbnail &&
                          /^https?:\/\//i.test(c.thumbnail) && (
                            <img
                              src={c.thumbnail}
                              alt=""
                              loading="lazy"
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                          )}

                        {(!c.thumbnail ||
                          !/^https?:\/\//i.test(c.thumbnail)) && (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <BookOpen className="h-5 w-5 text-white/80" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="line-clamp-1 font-semibold">
                          {c.title}
                        </p>

                        <p className="text-xs text-muted-foreground">
                          {c.instructor}
                        </p>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>{c.category}</TableCell>

                  <TableCell>
                    <Badge variant="outline">
                      {c.level}
                    </Badge>
                  </TableCell>

                  <TableCell>
                    {c.grade !== null ? (
                      <Badge variant="muted">
                        Kelas {c.grade}
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Belum diatur
                      </span>
                    )}
                  </TableCell>

                  <TableCell>
                    {c.premium ? (
                      <Badge className="bg-amber-500 text-white hover:bg-amber-600">
                        Premium
                      </Badge>
                    ) : (
                      <Badge
                        variant="outline"
                        className="border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                      >
                        Gratis
                      </Badge>
                    )}
                  </TableCell>

                  <TableCell>
                    {c.status === "Archived" ? (
                      <Badge variant="muted">
                        Diarsipkan
                      </Badge>
                    ) : (
                      <PublishBadge status={c.status} />
                    )}
                  </TableCell>

                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Aksi untuk ${c.title}`}
                          disabled={studioLoading || lifecycleLoading}
                          className="rounded-xl hover:bg-emerald-100/70 dark:hover:bg-emerald-950/50"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>

                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => openEditForm(c)}
                        >
                          <Pencil className="mr-2 h-4 w-4" />
                          Edit Kursus
                        </DropdownMenuItem>

                        <DropdownMenuItem
                          disabled={studioLoading}
                          onSelect={() => void openStudio(c)}
                        >
                          <BookOpen className="mr-2 h-4 w-4" />
                          Buka GradeUp Studio
                        </DropdownMenuItem>

                        {c.status !== "Archived" && (
                          <DropdownMenuItem
                            onSelect={() => {
                              setRemovingAction("archive");
                              setRemoving(c);
                            }}
                          >
                            <Archive className="mr-2 h-4 w-4" />
                            Arsipkan Kursus
                          </DropdownMenuItem>
                        )}

                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onSelect={() => {
                            setRemovingAction("delete");
                            setRemoving(c);
                          }}
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          Hapus Permanen
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {totalCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-100 p-4 text-sm text-muted-foreground dark:border-emerald-900/30">
            <span>
              Menampilkan {(currentPage - 1) * pageSize + 1}–
              {Math.min(currentPage * pageSize, totalCount)} dari{" "}
              {totalCount} kursus
            </span>
            <span className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 1 || loading}
                onClick={() =>
                  setCurrentPage((page) => Math.max(1, page - 1))
                }
              >
                Sebelumnya
              </Button>
              <span>
                Halaman {currentPage} dari {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages || loading}
                onClick={() =>
                  setCurrentPage((page) =>
                    Math.min(totalPages, page + 1)
                  )
                }
              >
                Berikutnya
              </Button>
            </span>
          </div>
        )}
      </Card>

      {/* =========================================
          BULK IMPORT DIALOG
      ========================================= */}

      <Dialog
        open={bulkOpen}
        onOpenChange={(open) => {
          if (!open && !bulkSaving) {
            setBulkOpen(false);
            resetBulkImport();
          }
        }}
      >
        <DialogContent
          className={cn(
            dialogSurface,
            "max-h-[90vh] max-w-4xl overflow-y-auto rounded-3xl"
          )}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
                <FileSpreadsheet className="h-5 w-5" />
              </span>
              Impor Massal Kursus
            </DialogTitle>

            <DialogDescription>
              Unggah file Excel untuk menambahkan banyak kursus
              sekaligus ke GradeUp.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <div className="rounded-2xl border border-dashed border-emerald-300/70 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/70 p-5 transition-colors duration-300 hover:border-emerald-400 dark:border-emerald-800/60 dark:from-emerald-950/30 dark:via-slate-900 dark:to-teal-950/20">
              <div className="flex flex-col items-center gap-3 text-center">
                <div className="rounded-full bg-emerald-100 p-3 dark:bg-emerald-950">
                  <Upload className="h-7 w-7 text-teal-700 dark:text-emerald-300" />
                </div>

                <div>
                  <p className="font-semibold">
                    Pilih File Excel
                  </p>

                  <p className="mt-1 text-xs text-muted-foreground">
                    Format .xlsx atau .xls, maksimal 10 MB dan
                    500 kursus.
                  </p>
                </div>

                <Input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleBulkFile}
                  disabled={bulkParsing || bulkSaving}
                  className="max-w-sm cursor-pointer"
                />

                {bulkFile && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <FileSpreadsheet className="h-4 w-4" />
                    <span className="max-w-[220px] truncate">
                      {bulkFile.name}
                    </span>

                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={resetBulkImport}
                      disabled={bulkParsing || bulkSaving}
                      aria-label="Hapus file"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  void downloadCourseTemplate().catch(() =>
                    toast.error("Gagal memuat modul Excel. Periksa koneksi lalu coba lagi.")
                  )
                }
                className="gap-2 rounded-xl border-slate-300 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:hover:border-teal-700 dark:hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                Download Template
              </Button>

              <p className="text-xs text-muted-foreground">
                Pastikan nama kategori sama dengan kategori di GradeUp.
              </p>
            </div>

            {bulkParsing && (
              <div className="flex items-center justify-center gap-3 rounded-2xl border border-emerald-200/60 bg-white/70 p-6 dark:border-emerald-900/40 dark:bg-slate-900/60">
                <Loader2 className="h-5 w-5 animate-spin text-teal-600 dark:text-emerald-400" />

                <p className="text-sm text-muted-foreground">
                  Membaca dan memvalidasi file Excel...
                </p>
              </div>
            )}

            {bulkRows.length > 0 && !bulkParsing && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Card className="rounded-2xl border-emerald-200/60 bg-white/80 p-3 dark:border-emerald-900/40 dark:bg-slate-900/70">
                    <p className="text-xs text-muted-foreground">
                      Total Data
                    </p>

                    <p className="mt-1 text-2xl font-bold tabular-nums">
                      {bulkRows.length}
                    </p>
                  </Card>

                  <Card className="rounded-2xl border-emerald-300/60 bg-emerald-50/70 p-3 dark:border-emerald-800/50 dark:bg-emerald-950/30">
                    <p className="text-xs text-muted-foreground">
                      Data Valid
                    </p>

                    <p className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                      {validBulkRows.length}
                    </p>
                  </Card>

                  <Card className="rounded-2xl border-red-200/60 bg-red-50/40 p-3 dark:border-red-900/40 dark:bg-red-950/20">
                    <p className="text-xs text-muted-foreground">
                      Perlu Diperbaiki
                    </p>

                    <p className="mt-1 text-2xl font-bold text-destructive tabular-nums">
                      {invalidBulkRows.length}
                    </p>
                  </Card>
                </div>

                <div className="overflow-hidden rounded-2xl border border-emerald-200/60 bg-white/70 dark:border-emerald-900/40 dark:bg-slate-900/60">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/60 bg-emerald-50/60 p-3 dark:border-emerald-900/40 dark:bg-slate-800/50">
                    <div>
                      <p className="text-sm font-semibold">
                        Pratinjau Data
                      </p>

                      <p className="text-xs text-muted-foreground">
                        Periksa data sebelum menyimpan ke database.
                      </p>
                    </div>

                    <Badge variant="outline">
                      {bulkRows.length} baris
                    </Badge>
                  </div>

                  <div className="max-h-[320px] overflow-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Baris</TableHead>
                          <TableHead>Judul Kursus</TableHead>
                          <TableHead>Jenjang</TableHead>
                          <TableHead>Kelas</TableHead>
                          <TableHead>Kategori</TableHead>
                          <TableHead>Status Validasi</TableHead>
                        </TableRow>
                      </TableHeader>

                      <TableBody>
                        {bulkRows.map((row) => (
                          <TableRow
                            key={row.rowNumber}
                            className="transition-colors duration-200 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30"
                          >
                            <TableCell className="tabular-nums">
                              {row.rowNumber}
                            </TableCell>

                            <TableCell className="min-w-[180px]">
                              <p className="font-medium">
                                {row.title || "-"}
                              </p>

                              {row.errors.length > 0 && (
                                <ul className="mt-1 space-y-1">
                                  {row.errors.map((message, index) => (
                                    <li
                                      key={`${row.rowNumber}-${index}`}
                                      className="text-xs text-destructive"
                                    >
                                      • {message}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </TableCell>

                            <TableCell>{row.level}</TableCell>

                            <TableCell>
                              {row.grade || "-"}
                            </TableCell>

                            <TableCell>
                              {row.category || "-"}
                            </TableCell>

                            <TableCell>
                              {row.errors.length === 0 ? (
                                <Badge className="bg-emerald-600 text-white">
                                  Valid
                                </Badge>
                              ) : (
                                <Badge variant="danger">
                                  Periksa
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />

                    <div className="text-sm">
                      <p className="font-semibold">
                        Semua kursus akan disimpan sebagai Draft.
                      </p>

                      <p className="mt-1 text-xs text-muted-foreground">
                        Kursus tidak langsung ditampilkan kepada siswa.
                        Admin dapat memeriksa dan menerbitkannya setelah
                        proses impor selesai.
                      </p>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setBulkOpen(false);
                resetBulkImport();
              }}
              disabled={bulkSaving}
              className="rounded-xl"
            >
              Batal
            </Button>

            <Button
              type="button"
              onClick={() => void saveBulkCourses()}
              disabled={
                bulkSaving ||
                bulkParsing ||
                validBulkRows.length === 0
              }
              className="gap-2 rounded-xl bg-teal-700 font-bold text-white transition-colors duration-300 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              {bulkSaving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Mengimpor...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Impor {validBulkRows.length} Kursus
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =========================================
          COURSE FORM DIALOG
      ========================================= */}

      <Dialog
        open={!!draft}
        onOpenChange={(open) => {
          if (!open && !saving) {
            setDraft(null);
            setErrs({});
            setThumbnailPreviewError(false);
          }
        }}
      >
        <DialogContent
          className={cn(
            dialogSurface,
            "max-h-[90vh] max-w-xl overflow-y-auto rounded-3xl"
          )}
        >
          {draft && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {draft.id ? "Edit Kursus" : "Tambah Kursus"}
                </DialogTitle>

                <DialogDescription>
                  Isi informasi kursus dan tambahkan gambar agar
                  tampilan materi lebih menarik.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5 py-2">
                <div className="space-y-2">
                  <Label htmlFor="c-title">
                    Judul Kursus
                  </Label>

                  <Input
                    id="c-title"
                    value={draft.title}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        title: event.target.value,
                      })
                    }
                    placeholder="Contoh: Matematika Dasar"
                  />

                  <FieldError message={errs.title} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="c-desc">
                    Deskripsi
                  </Label>

                  <textarea
                    id="c-desc"
                    className="flex min-h-[90px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    value={draft.description}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        description: event.target.value,
                      })
                    }
                    placeholder="Jelaskan gambaran umum kursus..."
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Kategori</Label>

                    <Select
                      value={draft.category}
                      onValueChange={(value) =>
                        setDraft({
                          ...draft,
                          category: value,
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih kategori" />
                      </SelectTrigger>

                      <SelectContent>
                        {categories.length > 0 ? (
                          categories.map((c) => (
                            <SelectItem
                              key={c.id}
                              value={c.name}
                            >
                              {c.name}
                            </SelectItem>
                          ))
                        ) : (
                          <SelectItem value="Matematika">
                            Matematika
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Jenjang</Label>

                    <Select
                      value={draft.level}
                      onValueChange={(value) => {
                        const nextLevel = value as Level;
                        const nextGrades =
                          getGradeOptions(nextLevel);

                        setDraft({
                          ...draft,
                          level: nextLevel,
                          grade: nextGrades[0] ?? null,
                        });

                        setErrs((previous) => ({
                          ...previous,
                          grade: "",
                        }));
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih jenjang" />
                      </SelectTrigger>

                      <SelectContent>
                        {LEVELS.map((level) => (
                          <SelectItem
                            key={level}
                            value={level}
                          >
                            {level}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <Label>Kelas</Label>

                    <Select
                      value={
                        draft.grade !== null
                          ? String(draft.grade)
                          : ""
                      }
                      onValueChange={(value) => {
                        setDraft({
                          ...draft,
                          grade: Number(value),
                        });

                        setErrs((previous) => ({
                          ...previous,
                          grade: "",
                        }));
                      }}
                      disabled={
                        getGradeOptions(draft.level).length === 0
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih kelas" />
                      </SelectTrigger>

                      <SelectContent>
                        {getGradeOptions(draft.level).map(
                          (grade) => (
                            <SelectItem
                              key={grade}
                              value={String(grade)}
                            >
                              Kelas {grade}
                            </SelectItem>
                          )
                        )}
                      </SelectContent>
                    </Select>

                    <FieldError message={errs.grade} />

                    <p className="text-xs text-muted-foreground">
                      Pilihan kelas akan menyesuaikan jenjang yang dipilih.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="c-ins">
                    Nama Pengajar
                  </Label>

                  <Input
                    id="c-ins"
                    value={draft.instructor}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        instructor: event.target.value,
                      })
                    }
                    placeholder="Nama pengajar atau lembaga"
                  />

                  <FieldError message={errs.instructor} />
                </div>

                <div className={cn(insetPanel, "space-y-3 p-4")}>
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-teal-700 dark:bg-emerald-950 dark:text-emerald-300">
                      <ImageIcon className="h-5 w-5" />
                    </span>

                    <div>
                      <Label htmlFor="c-thumbnail">
                        Gambar Thumbnail Kursus
                      </Label>

                      <p className="text-xs text-muted-foreground">
                        Gambar utama yang akan tampil pada kartu materi.
                      </p>
                    </div>
                  </div>

                  <Input
                    id="c-thumbnail"
                    type="url"
                    value={draft.thumbnail}
                    onChange={(event) => {
                      setDraft({
                        ...draft,
                        thumbnail: event.target.value,
                      });

                      setThumbnailPreviewError(false);
                    }}
                    placeholder="https://contoh.com/gambar-materi.jpg"
                    aria-invalid={!!errs.thumbnail}
                  />

                  <FieldError message={errs.thumbnail} />

                  <p className="text-xs text-muted-foreground">
                    Gunakan URL gambar publik yang diawali
                    https:// atau http://. Disarankan gambar
                    landscape dengan rasio 16:9.
                  </p>

                  {draft.thumbnail.trim() &&
                    /^https?:\/\/.+/i.test(
                      draft.thumbnail.trim()
                    ) && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs">
                            Pratinjau Gambar
                          </Label>

                          <Badge variant="outline">
                            16:9
                          </Badge>
                        </div>

                        <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-emerald-200/60 bg-muted shadow-sm dark:border-emerald-900/40">
                          {!thumbnailPreviewError ? (
                            <img
                              key={draft.thumbnail}
                              src={draft.thumbnail.trim()}
                              alt="Pratinjau thumbnail kursus"
                              className="h-full w-full object-cover"
                              onError={() => {
                                setThumbnailPreviewError(true);
                              }}
                              onLoad={() => {
                                setThumbnailPreviewError(false);
                              }}
                            />
                          ) : (
                            <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center">
                              <AlertCircle className="h-8 w-8 text-destructive" />

                              <p className="text-sm font-medium">
                                Gambar tidak dapat dimuat
                              </p>

                              <p className="text-xs text-muted-foreground">
                                Periksa kembali URL gambar atau
                                gunakan alamat gambar lain.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                  {!draft.thumbnail.trim() && (
                    <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-300/70 bg-background/70 text-muted-foreground dark:border-emerald-800/60">
                      <ImageIcon className="h-9 w-9 opacity-40" />

                      <p className="text-xs">
                        Belum ada gambar thumbnail
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-6 border-t border-emerald-200/60 pt-4 dark:border-emerald-900/40">
                  <div className="flex items-center gap-3">
                    <Switch
                      id="c-prem"
                      checked={draft.premium}
                      onCheckedChange={(value) =>
                        setDraft({
                          ...draft,
                          premium: value,
                        })
                      }
                    />

                    <Label htmlFor="c-prem">
                      Kursus Premium
                    </Label>
                  </div>

                  {!draft.archived && (
                    <div className="flex items-center gap-3">
                      <Switch
                        id="c-pub"
                        checked={draft.published}
                        onCheckedChange={(value) =>
                          setDraft({
                            ...draft,
                            published: value,
                          })
                        }
                      />

                      <Label htmlFor="c-pub">
                        Terbitkan Kursus
                      </Label>
                    </div>
                  )}
                </div>

                {draft.archived && (
                  <div className="rounded-2xl border border-muted bg-muted/30 p-3">
                    <div className="flex items-start gap-2">
                      <Archive className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />

                      <p className="text-sm text-muted-foreground">
                        Kursus ini sedang diarsipkan. Mengedit
                        informasi tidak akan mengubah status arsip
                        atau menampilkannya kembali kepada siswa.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => {
                    setDraft(null);
                    setErrs({});
                    setThumbnailPreviewError(false);
                  }}
                  disabled={saving}
                  className="rounded-xl"
                >
                  Batal
                </Button>

                <Button
                  onClick={saveCourse}
                  disabled={saving}
                  className="gap-2 rounded-xl bg-teal-700 font-bold text-white transition-colors duration-300 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Simpan Kursus
                    </>
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* =========================================
          ARCHIVE / DELETE CONFIRMATION
      ========================================= */}

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => {
          if (!open && !lifecycleLoading) {
            setRemoving(null);
          }
        }}
        title={
          removingAction === "archive"
            ? "Arsipkan kursus?"
            : "Hapus kursus secara permanen?"
        }
        description={
          removingAction === "archive"
            ? `Kursus "${removing?.title ?? ""}" akan disembunyikan dari katalog pembelajaran siswa. Riwayat belajar, XP, dan hasil evaluasi tetap dipertahankan.`
            : `Kursus "${removing?.title ?? ""}" akan dihapus permanen beserta modul dan materi turunannya jika tidak memiliki riwayat belajar, transaksi XP, atau pengerjaan asesmen siswa.`
        }
        destructive={removingAction === "delete"}
        confirmLabel={
          lifecycleLoading
            ? "Memproses..."
            : removingAction === "archive"
              ? "Arsipkan Kursus"
              : "Hapus Permanen"
        }
        onConfirm={handleCourseLifecycle}
      />

      <AdminDecor />
    </div>
  );
}
