import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { loadXlsx } from "@/lib/xlsx-lazy";
import {
  Download,
  MoreHorizontal,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  Upload,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";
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
import { FieldError } from "@/components/auth/auth-bits";
import { SymbolWarning } from "@/components/admin/symbol-warning";
import { QuestionImageField } from "@/components/admin/question-image-field";
import { validateQuestionImageUrl } from "@/utils/question-image";
import { ExcelImportReport } from "@/components/admin/excel-import-report";
import { validateQuestionOptions } from "@/components/admin/question-validation";
import { supabase } from "@/lib/supabase";
import {
  downloadQuestionTemplate,
  parseQuestionsExcel,
} from "@/utils/excel-helpers";
import {
  normalizeQuestionType,
  normalizeTrueFalseKey,
  questionTypeLabel,
  toDbPayload,
  validateComplexQuestion,
  type ComplexQuestionType,
  type ComplexStatement,
} from "@/utils/complex-questions";

interface QuestionOption {
  id: string;
  text: string;
}

interface QuestionItem {
  id: string;
  category: string;
  grade: number | null;
  question_text: string;
  options: QuestionOption[];
  correct_answer: string;
  explanation?: string;
  image_url?: string | null;
  image_alt?: string | null;
  created_at?: string;
  question_type: ComplexQuestionType;
  level: number | null;
  indicator: string | null;
  statements: ComplexStatement[];
  correct_answers: string[] | null;
}

type Draft = {
  id?: string;
  category: string;
  question_text: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correct_answer: string;
  explanation: string;
  image_url: string;
  image_alt: string;
  question_type: ComplexQuestionType;
  level: number | null;
  indicator: string;
  statement1: string;
  statement2: string;
  statement3: string;
  statementKey1: string;
  statementKey2: string;
  statementKey3: string;
  multiCorrect: string[];
};

const emptyDraft: Draft = {
  category: "Matematika",
  question_text: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correct_answer: "A",
  explanation: "",
  image_url: "",
  image_alt: "",
  question_type: "pilihan_ganda",
  level: null,
  indicator: "",
  statement1: "",
  statement2: "",
  statement3: "",
  statementKey1: "Benar",
  statementKey2: "Benar",
  statementKey3: "Benar",
  multiCorrect: [],
};

/* ------------------------------------------------------------------ */
/* Dekorasi visual (murni tampilan, tidak interaktif)                  */
/* ------------------------------------------------------------------ */

const patternLine =
  "[--gu-line:rgba(15,118,110,0.10)] dark:[--gu-line:rgba(52,211,153,0.09)]";

const panelSurface =
  "border border-emerald-200/70 bg-card/90 shadow-[0_16px_44px_-28px_rgba(15,118,110,0.4)] backdrop-blur-sm dark:border-emerald-900/40";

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
      .gu-drift { animation: gu-drift 20s ease-in-out infinite; }
      .gu-drift-rev { animation: gu-drift-rev 24s ease-in-out infinite; }
      .gu-reveal { animation: gu-reveal 0.6s cubic-bezier(0.22, 1, 0.36, 1) both; }

      .gu-grid {
        background-image:
          linear-gradient(to right, var(--gu-line) 1px, transparent 1px),
          linear-gradient(to bottom, var(--gu-line) 1px, transparent 1px);
        background-size: 40px 40px;
        -webkit-mask-image: radial-gradient(ellipse 80% 70% at 50% 0%, #000 20%, transparent 100%);
        mask-image: radial-gradient(ellipse 80% 70% at 50% 0%, #000 20%, transparent 100%);
      }

      @media (prefers-reduced-motion: reduce) {
        .gu-drift, .gu-drift-rev, .gu-reveal {
          animation: none !important;
        }
      }
    `}</style>
  );
}

function DecorLayer({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      {children}
    </div>
  );
}

export default function AdminQuestionsPage() {
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [categories, setCategories] = useState<
    { id: string; name: string }[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [answerFilter, setAnswerFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");

  // Paginasi server: browser hanya menerima satu halaman soal,
  // bukan seluruh bank soal.
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;
  const [totalCount, setTotalCount] = useState(0);
  const [grandTotal, setGrandTotal] = useState(0);
  const [debouncedQ, setDebouncedQ] = useState("");
  const [downloading, setDownloading] = useState(false);
  // Laporan impor Excel terakhir: baris ditolak + peringatan simbol.
  const [importReport, setImportReport] = useState<{
    errors: string[];
    warnings: string[];
  } | null>(null);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<QuestionItem | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // Total seluruh bank soal bersifat global: cukup sekali, lalu
  // disegarkan setelah tambah/ubah/hapus soal.
  const grandTotalLoadedRef = useRef(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Pencarian diberi jeda agar tidak menembak server tiap ketikan.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [q]);

  // Kembali ke halaman pertama saat filter berubah.
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedQ, category, answerFilter, gradeFilter]);

  // Query filter bersama untuk daftar dan unduhan Excel.
  const buildQuestionQuery = useCallback(
    (withCount: boolean) => {
      let query = supabase
        .from("questions")
        .select(
          "id, category, grade, question_text, options, correct_answer, explanation, image_url, image_alt, created_at, question_type, level, indicator, statements, correct_answers",
          withCount ? { count: "exact" } : undefined
        )
        .order("created_at", { ascending: false })
        .order("id", { ascending: false });

      if (debouncedQ) {
        const keyword = debouncedQ.replace(/[%_\\]/g, "\\$&");
        query = query.ilike("question_text", `%${keyword}%`);
      }
      if (category !== "all") query = query.eq("category", category);
      if (answerFilter !== "all") {
        query = query.eq("correct_answer", answerFilter);
      }
      if (gradeFilter !== "all") {
        query = query.eq("grade", Number(gradeFilter));
      }
      return query;
    },
    [debouncedQ, category, answerFilter, gradeFilter]
  );

  // Memuat kategori sekali.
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
      } else if (data) {
        setCategories(data);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Memuat satu halaman soal + hitungan dari server.
  const fetchData = useCallback(async (withGrandTotal = false) => {
    setLoading(true);
    setError(null);
    const loadGrandTotal =
      withGrandTotal || !grandTotalLoadedRef.current;

    try {
      const from = (currentPage - 1) * pageSize;
      const pageResult = await buildQuestionQuery(true).range(
        from,
        from + pageSize - 1
      );
      if (pageResult.error) throw pageResult.error;

      setQuestions((pageResult.data ?? []) as QuestionItem[]);
      setTotalCount(pageResult.count ?? 0);

      if (loadGrandTotal) {
        const totalResult = await supabase
          .from("questions")
          .select("id", { count: "exact", head: true });
        if (totalResult.error) throw totalResult.error;
        grandTotalLoadedRef.current = true;
        setGrandTotal(totalResult.count ?? 0);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data bank soal."
      );
    } finally {
      setLoading(false);
    }
  }, [buildQuestionQuery, currentPage]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // `filtered` kini adalah baris halaman aktif dari server;
  // total hasil filter ada di totalCount.
  const filtered = questions;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const paginatedQuestions = questions;

  // Jaga agar halaman aktif tetap valid setelah data/filter berubah.
  useEffect(() => {
    if (totalCount > 0 && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalCount, totalPages]);

  const allFilteredSelected =
    paginatedQuestions.length > 0 &&
    paginatedQuestions.every((item) => selectedIds.includes(item.id));

  // Memilih atau membatalkan pilihan satu soal.
  const toggleQuestion = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((itemId) => itemId !== id)
        : [...current, id]
    );
  };

  // Pilih semua hanya pada halaman yang sedang dibuka.
  const toggleAllFiltered = () => {
    if (allFilteredSelected) {
      const pageIds = new Set(paginatedQuestions.map((item) => item.id));

      setSelectedIds((current) =>
        current.filter((id) => !pageIds.has(id))
      );
    } else {
      setSelectedIds((current) => [
        ...new Set([
          ...current,
          ...paginatedQuestions.map((item) => item.id),
        ]),
      ]);
    }
  };

  // Mengembalikan semua filter ke kondisi awal.
  const clearFilters = () => {
    setQ("");
    setCategory("all");
    setAnswerFilter("all");
    setGradeFilter("all");
    setSelectedIds([]);
  };

  // Download hasil filter sebagai Excel, dibatasi jujur:
  // maksimal 2.000 soal pertama; bila hasil filter lebih banyak,
  // pengguna diberi tahu jumlah yang benar-benar terunduh.
  const EXPORT_LIMIT = 2000;
  const downloadBankSoal = async () => {
    if (totalCount === 0 || downloading) {
      if (totalCount === 0) toast.error("Tidak ada soal yang bisa diunduh.");
      return;
    }

    setDownloading(true);
    // Chunk Excel dimuat sejajar dengan pengambilan baris ekspor.
    const xlsxPromise = loadXlsx();
    try {
      const rows: QuestionItem[] = [];
      const batchSize = 500;
      while (rows.length < Math.min(totalCount, EXPORT_LIMIT)) {
        const from = rows.length;
        const { data, error: exportError } = await buildQuestionQuery(false)
          .range(from, from + batchSize - 1);
        if (exportError) throw exportError;
        const batch = (data ?? []) as QuestionItem[];
        rows.push(...batch);
        if (batch.length < batchSize) break;
      }

      const data = rows.map((item, index) => ({
        No: index + 1,
        Pertanyaan: item.question_text,
        Kategori: item.category,
        "Jenis Soal": questionTypeLabel(
          normalizeQuestionType(item.question_type)
        ),
        Level: item.level ?? "",
        Indikator: item.indicator ?? "",
        "Pilihan A": item.options?.[0]?.text ?? "",
        "Pilihan B": item.options?.[1]?.text ?? "",
        "Pilihan C": item.options?.[2]?.text ?? "",
        "Pilihan D": item.options?.[3]?.text ?? "",
        "Kunci Jawaban": item.correct_answer,
        "Pernyataan 1": item.statements?.[0]?.text ?? "",
        "Pernyataan 2": item.statements?.[1]?.text ?? "",
        "Pernyataan 3": item.statements?.[2]?.text ?? "",
        "Kunci Kompleks": (item.correct_answers ?? []).join(", "),
        Pembahasan: item.explanation ?? "",
        "URL Gambar": item.image_url ?? "",
        "Alt Gambar": item.image_alt ?? "",
        "Tanggal Dibuat": item.created_at
          ? new Date(item.created_at).toLocaleString("id-ID")
          : "",
      }));

      const XLSX = await xlsxPromise;
      const worksheet = XLSX.utils.json_to_sheet(data);
      worksheet["!cols"] = [
        { wch: 7 },
        { wch: 55 },
        { wch: 22 },
        { wch: 22 },
        { wch: 8 },
        { wch: 30 },
        { wch: 35 },
        { wch: 35 },
        { wch: 35 },
        { wch: 35 },
        { wch: 16 },
        { wch: 35 },
        { wch: 35 },
        { wch: 35 },
        { wch: 16 },
        { wch: 50 },
        { wch: 22 },
      ];
      worksheet["!freeze"] = {
        xSplit: 0,
        ySplit: 1,
        topLeftCell: "A2",
        activePane: "bottomLeft",
        state: "frozen",
      };
      worksheet["!autofilter"] = {
        ref: XLSX.utils.encode_range({
          s: { r: 0, c: 0 },
          e: { r: data.length, c: 16 },
        }),
      };

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Bank Soal");
      workbook.Props = {
        Title: "Bank Soal GradeUp",
        Subject: "Data Bank Soal",
        Author: "GradeUp",
        CreatedDate: new Date(),
      };

      const date = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(workbook, `gradeup-bank-soal-${date}.xlsx`);

      if (totalCount > rows.length) {
        toast.warning(
          `Terunduh ${rows.length} dari ${totalCount} soal hasil filter (batas unduhan ${EXPORT_LIMIT}). Persempit filter untuk mengunduh sisanya.`
        );
      } else {
        toast.success(
          `Berhasil mengunduh ${rows.length} soal dalam format Excel.`
        );
      }
    } catch (err: unknown) {
      toast.error(
        "Gagal membuat file Excel: " +
          (err instanceof Error ? err.message : "Terjadi kesalahan.")
      );
    } finally {
      setDownloading(false);
    }
  };

  // Import soal dari file Excel.
  const handleFileUpload = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);

    try {
      const {
        questions: parsedQuestions,
        errors: importErrors,
        warnings: importWarnings,
      } = await parseQuestionsExcel(file);

      setImportReport({
        errors: importErrors,
        warnings: importWarnings,
      });

      if (parsedQuestions.length === 0) {
        toast.error(
          "Tidak ada soal yang diimpor. Semua baris ditolak, lihat laporan impor di bawah."
        );
        return;
      }

      const { error: err } = await supabase
        .from("questions")
        .insert(parsedQuestions);

      if (err) throw err;

      if (importErrors.length > 0 || importWarnings.length > 0) {
        toast.warning(
          `Berhasil mengimpor ${parsedQuestions.length} soal ke Bank Soal. ` +
            "Ada baris yang ditolak atau peringatan simbol, lihat laporan impor di bawah."
        );
      } else {
        toast.success(
          `Berhasil mengimpor ${parsedQuestions.length} soal ke Bank Soal!`
        );
      }

      setSelectedIds([]);
      await fetchData(true);
    } catch (err: unknown) {
      toast.error(
        "Gagal mengimpor Excel: " +
          (err instanceof Error ? err.message : "Terjadi kesalahan.")
      );
    } finally {
      setLoading(false);
      event.target.value = "";
    }
  };

  // Menambah atau memperbarui soal.
  const save = async () => {
    if (!draft) return;

    const e: Record<string, string> = {};

    if (!draft.question_text.trim()) {
      e.question_text = "Pertanyaan wajib diisi.";
    }

    const draftOptions = [
      { id: "A", text: draft.optionA },
      { id: "B", text: draft.optionB },
      { id: "C", text: draft.optionC },
      { id: "D", text: draft.optionD },
    ];

    if (draft.question_type === "pilihan_ganda") {
      // Validasi pilihan bersama: minimal 3 terisi, tidak ada duplikat
      // persis, dan kunci wajib menunjuk pilihan yang terisi.
      const { optionsError, correctAnswerError } =
        validateQuestionOptions(draftOptions, draft.correct_answer);

      if (optionsError) e.options = optionsError;
      if (correctAnswerError) e.correct_answer = correctAnswerError;
    } else {
      // Soal kompleks: validasi pernyataan / himpunan jawaban.
      const complexErrors = validateComplexQuestion({
        question_type: draft.question_type,
        question_text: draft.question_text,
        options: draftOptions,
        correct_answer: draft.correct_answer,
        statements: [
          { id: "1", text: draft.statement1 },
          { id: "2", text: draft.statement2 },
          { id: "3", text: draft.statement3 },
        ],
        statement_keys: [
          draft.statementKey1,
          draft.statementKey2,
          draft.statementKey3,
        ],
        correct_option_ids: draft.multiCorrect,
      });

      if (complexErrors.length > 0) {
        e.complex = complexErrors.join(" ");
      }
    }

    const imageError = validateQuestionImageUrl(draft.image_url);
    if (imageError) e.image = imageError;

    setErrs(e);

    if (Object.keys(e).length > 0) return;

    setSaving(true);

    // Payload soal (termasuk jenis/level/indikator/pernyataan/kunci
    // terstruktur). Pilihan kosong tidak ikut disimpan agar siswa
    // tidak melihat pilihan blank; huruf pilihan yang terisi tetap
    // dipertahankan. Benar/Salah menyimpan options: [].
    const payload = toDbPayload({
      question_type: draft.question_type,
      question_text: draft.question_text,
      options: draftOptions,
      correct_answer: draft.correct_answer,
      statements: [
        { id: "1", text: draft.statement1 },
        { id: "2", text: draft.statement2 },
        { id: "3", text: draft.statement3 },
      ],
      statement_keys: [
        draft.statementKey1,
        draft.statementKey2,
        draft.statementKey3,
      ],
      correct_option_ids: draft.multiCorrect,
      category: draft.category,
      level: draft.level,
      indicator: draft.indicator,
      explanation: draft.explanation,
      image_url: draft.image_url,
      image_alt: draft.image_alt,
    });

    try {
      if (draft.id) {
        const { error: err } = await supabase
          .from("questions")
          .update(payload)
          .eq("id", draft.id);

        if (err) throw err;

        toast.success("Soal berhasil diperbarui.");
      } else {
        const { error: err } = await supabase
          .from("questions")
          .insert([payload]);

        if (err) throw err;

        toast.success("Soal berhasil ditambahkan.");
      }

      setDraft(null);
      await fetchData(true);
    } catch (err: unknown) {
      toast.error(
        "Gagal menyimpan: " +
          (err instanceof Error ? err.message : "Terjadi kesalahan.")
      );
    } finally {
      setSaving(false);
    }
  };

  // Menghapus satu soal.
  const handleDelete = async () => {
    if (!removing) return;

    try {
      const { error: err } = await supabase
        .from("questions")
        .delete()
        .eq("id", removing.id);

      if (err) throw err;

      toast.success("Soal berhasil dihapus.");

      setSelectedIds((current) =>
        current.filter((id) => id !== removing.id)
      );

      setRemoving(null);
      await fetchData(true);
    } catch (err: unknown) {
      toast.error(
        "Gagal menghapus: " +
          (err instanceof Error ? err.message : "Terjadi kesalahan.")
      );
    }
  };

  // Menghapus beberapa soal sekaligus.
  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;

    setBulkDeleting(true);

    try {
      const { error: err } = await supabase
        .from("questions")
        .delete()
        .in("id", selectedIds);

      if (err) throw err;

      toast.success(
        `Berhasil menghapus ${selectedIds.length} soal.`
      );

      setSelectedIds([]);
      setBulkDeleteOpen(false);

      await fetchData(true);
    } catch (err: unknown) {
      toast.error(
        "Gagal menghapus soal: " +
          (err instanceof Error ? err.message : "Terjadi kesalahan.")
      );
    } finally {
      setBulkDeleting(false);
    }
  };

  // Pernyataan Benar/Salah di dialog: ditulis eksplisit per baris agar
  // TypeScript tetap ketat (kunci dinamis { [key]: value } akan
  // bentrok dengan field Draft yang bukan string, mis. level).
  const updateStatementText = (which: 1 | 2 | 3, value: string) => {
    if (!draft) return;
    if (which === 1) setDraft({ ...draft, statement1: value });
    else if (which === 2) setDraft({ ...draft, statement2: value });
    else setDraft({ ...draft, statement3: value });
  };

  const updateStatementKey = (which: 1 | 2 | 3, value: string) => {
    if (!draft) return;
    if (which === 1) setDraft({ ...draft, statementKey1: value });
    else if (which === 2) setDraft({ ...draft, statementKey2: value });
    else setDraft({ ...draft, statementKey3: value });
  };

  return (
    <div className="relative isolate space-y-6">
      <AdminStyles />

      <DecorLayer>
        <div className={`gu-grid absolute inset-0 ${patternLine}`} />
        <div className="gu-drift absolute -right-24 -top-24 h-80 w-80 rounded-full bg-emerald-300/30 blur-3xl dark:bg-emerald-600/10" />
        <div className="gu-drift-rev absolute -left-24 top-1/3 h-72 w-72 rounded-full bg-teal-300/25 blur-3xl dark:bg-teal-600/10" />
      </DecorLayer>

      {/* HEADER */}
      <div className="gu-reveal relative overflow-hidden rounded-3xl border border-emerald-200/70 bg-gradient-to-br from-emerald-100/80 via-white/70 to-teal-100/70 p-5 shadow-[0_20px_50px_-30px_rgba(15,118,110,0.45)] backdrop-blur-sm dark:border-emerald-900/40 dark:from-emerald-950/60 dark:via-slate-900/60 dark:to-teal-950/50 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-emerald-400/30 blur-3xl dark:bg-emerald-500/15" />
          <div className="absolute -bottom-24 left-1/3 h-52 w-52 rounded-full bg-teal-400/20 blur-3xl dark:bg-teal-500/10" />
          <div className="absolute -right-10 top-6 h-40 w-40 rounded-full border border-emerald-400/30 dark:border-emerald-400/10" />
          <div className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/60 to-transparent dark:via-emerald-500/30" />
        </div>

        <div className="relative">
          <PageHeader
            title="Bank Soal"
            description="Kelola, cari, unduh, dan hapus kumpulan soal GradeUp."
            actions={
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={downloadQuestionTemplate}
                  className="gap-2 bg-background/70 backdrop-blur"
                >
                  <Download className="h-4 w-4" />
                  Template Excel
                </Button>

                <Button
                  variant="outline"
                  onClick={downloadBankSoal}
                  disabled={loading || downloading || totalCount === 0}
                  className="gap-2 bg-background/70 backdrop-blur"
                >
                  <Download className="h-4 w-4" />
                  Download Bank Soal
                </Button>

                <Label htmlFor="excel-upload" className="cursor-pointer">
                  <div className="flex h-9 items-center gap-2 rounded-md bg-emerald-100 px-3 py-2 text-sm font-medium text-emerald-900 transition-colors hover:bg-emerald-200 dark:bg-emerald-950 dark:text-emerald-100 dark:hover:bg-emerald-900">
                    <Upload className="h-4 w-4" />
                    Import Excel
                  </div>

                  <Input
                    id="excel-upload"
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    onChange={handleFileUpload}
                    disabled={loading}
                  />
                </Label>

                <Button
                  className="shadow-lg shadow-emerald-700/20"
                  onClick={() => {
                    setErrs({});
                    setDraft({ ...emptyDraft });
                  }}
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Tambah Soal
                </Button>
              </div>
            }
          />
        </div>
      </div>

      {importReport && (
        <ExcelImportReport
          errors={importReport.errors}
          warnings={importReport.warnings}
        />
      )}

      {/* FILTER */}
      <Card className={`space-y-4 p-4 ${panelSurface}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <SlidersHorizontal className="h-5 w-5" />
            </span>

            <div>
              <h3 className="font-semibold">Filter Bank Soal</h3>
              <p className="text-sm text-muted-foreground">
                Temukan soal berdasarkan pertanyaan, kategori, kelas, atau kunci jawaban.
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="gap-2"
          >
            <X className="h-4 w-4" />
            Reset Filter
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <div className="md:col-span-1">
            <SearchInput
              value={q}
              onChange={(value) => {
                setQ(value);
                setSelectedIds([]);
              }}
              placeholder="Cari teks soal..."
              className="w-full"
            />
          </div>

          <FilterSelect
            value={category}
            onChange={(value) => {
              setCategory(value);
              setSelectedIds([]);
            }}
            options={categories.map((c) => c.name)}
            allLabel="Semua Mata Pelajaran"
          />

          <Select
            value={gradeFilter}
            onValueChange={(value) => {
              setGradeFilter(value);
              setSelectedIds([]);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Semua Kelas" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="all">Semua Kelas</SelectItem>

              {Array.from({ length: 12 }, (_, index) => index + 1).map(
                (grade) => (
                  <SelectItem key={grade} value={String(grade)}>
                    Kelas {grade}
                  </SelectItem>
                )
              )}
            </SelectContent>
          </Select>

          <Select
            value={answerFilter}
            onValueChange={(value) => {
              setAnswerFilter(value);
              setSelectedIds([]);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Semua Kunci Jawaban" />
            </SelectTrigger>

            <SelectContent>
              <SelectItem value="all">Semua Kunci Jawaban</SelectItem>
              <SelectItem value="A">Kunci A</SelectItem>
              <SelectItem value="B">Kunci B</SelectItem>
              <SelectItem value="C">Kunci C</SelectItem>
              <SelectItem value="D">Kunci D</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-100 pt-3 dark:border-emerald-900/30">
          <div className="text-sm text-muted-foreground">
            <strong className="text-foreground">{totalCount}</strong>{" "}
            soal sesuai filter dari{" "}
            <strong className="text-foreground">{grandTotal}</strong>{" "}
            soal di bank soal
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="muted">
                {selectedIds.length} soal dipilih
              </Badge>

              <Button
                variant="destructive"
                size="sm"
                onClick={() => setBulkDeleteOpen(true)}
                className="gap-2"
              >
                <Trash2 className="h-4 w-4" />
                Hapus Terpilih
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedIds([])}
              >
                Batal Pilih
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* TABEL */}
      <Card className={`overflow-hidden ${panelSurface}`}>
        {loading ? (
          <TableSkeleton />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error} onRetry={() => void fetchData(true)} />
          </div>
        ) : totalCount === 0 ? (
          <div className="p-4">
            <EmptyState
              title="Soal tidak ditemukan"
              description="Coba ubah filter atau tambahkan pertanyaan baru."
            />
          </div>
        ) : (
          <>
            <Table>
              <TableHeader className="bg-emerald-50/80 dark:bg-emerald-950/30">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua soal pada halaman ini"
                      checked={allFilteredSelected}
                      onChange={toggleAllFiltered}
                      className="h-4 w-4 cursor-pointer accent-emerald-600"
                    />
                  </TableHead>

                  <TableHead>Pertanyaan</TableHead>
                  <TableHead>Kategori</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Kunci</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {paginatedQuestions.map((item) => (
                  <TableRow
                    key={item.id}
                    className={`transition-colors hover:bg-emerald-50/70 dark:hover:bg-emerald-950/25 ${
                      selectedIds.includes(item.id)
                        ? "bg-emerald-50 dark:bg-emerald-950/30"
                        : ""
                    }`}
                  >
                    <TableCell>
                      <input
                        type="checkbox"
                        aria-label={`Pilih soal ${item.question_text}`}
                        checked={selectedIds.includes(item.id)}
                        onChange={() => toggleQuestion(item.id)}
                        className="h-4 w-4 cursor-pointer accent-emerald-600"
                      />
                    </TableCell>

                    <TableCell className="max-w-md">
                      <p className="line-clamp-2 font-medium">
                        {item.question_text}
                      </p>

                      <p className="mt-1 text-xs text-muted-foreground">
                        Opsi: A. {item.options?.[0]?.text} · B.{" "}
                        {item.options?.[1]?.text}
                      </p>
                    </TableCell>

                    <TableCell>
                      <Badge
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/30"
                      >
                        {item.category}
                      </Badge>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <Badge variant="outline">
                          {questionTypeLabel(
                            normalizeQuestionType(item.question_type)
                          )}
                        </Badge>
                        {typeof item.level === "number" && (
                          <span className="text-xs text-muted-foreground">
                            Level {item.level}
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell>
                      <Badge className="bg-emerald-600 text-white shadow-sm shadow-emerald-700/20 hover:bg-emerald-700">
                        Opsi {item.correct_answer}
                      </Badge>
                    </TableCell>

                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>

                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => {
                              setErrs({});
                              setDraft({
                                id: item.id,
                                category: item.category,
                                question_text: item.question_text,
                                optionA:
                                  item.options?.find(
                                    (option) => option.id === "A"
                                  )?.text || "",
                                optionB:
                                  item.options?.find(
                                    (option) => option.id === "B"
                                  )?.text || "",
                                optionC:
                                  item.options?.find(
                                    (option) => option.id === "C"
                                  )?.text || "",
                                optionD:
                                  item.options?.find(
                                    (option) => option.id === "D"
                                  )?.text || "",
                                correct_answer: item.correct_answer || "A",
                                explanation: item.explanation || "",
                                image_url: item.image_url || "",
                                image_alt: item.image_alt || "",
                                question_type: normalizeQuestionType(
                                  item.question_type
                                ),
                                level:
                                  typeof item.level === "number"
                                    ? item.level
                                    : null,
                                indicator: item.indicator || "",
                                statement1: item.statements?.[0]?.text || "",
                                statement2: item.statements?.[1]?.text || "",
                                statement3: item.statements?.[2]?.text || "",
                                statementKey1:
                                  normalizeTrueFalseKey(
                                    item.correct_answers?.[0]
                                  ) ?? "Benar",
                                statementKey2:
                                  normalizeTrueFalseKey(
                                    item.correct_answers?.[1]
                                  ) ?? "Benar",
                                statementKey3:
                                  normalizeTrueFalseKey(
                                    item.correct_answers?.[2]
                                  ) ?? "Benar",
                                multiCorrect: (
                                  item.correct_answers ?? []
                                ).filter((id) =>
                                  ["A", "B", "C", "D"].includes(
                                    String(id).toUpperCase()
                                  )
                                ),
                              });
                            }}
                          >
                            <Pencil className="mr-2 h-4 w-4" />
                            Edit
                          </DropdownMenuItem>

                          <DropdownMenuItem
                            className="text-destructive"
                            onSelect={() => setRemoving(item)}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Hapus
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {totalCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-100 bg-gradient-to-r from-emerald-50/70 via-transparent to-teal-50/60 p-4 dark:border-emerald-900/30 dark:from-emerald-950/25 dark:to-teal-950/20">
                <p className="text-sm text-muted-foreground">
                  Menampilkan{" "}
                  <strong className="text-foreground">
                    {(currentPage - 1) * pageSize + 1}
                  </strong>
                  –
                  <strong className="text-foreground">
                    {Math.min(currentPage * pageSize, totalCount)}
                  </strong>
                  {" dari "}
                  <strong className="text-foreground">{totalCount}</strong>
                  {" soal"}
                </p>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage === 1}
                    onClick={() =>
                      setCurrentPage((page) => Math.max(1, page - 1))
                    }
                  >
                    Sebelumnya
                  </Button>

                  <span className="whitespace-nowrap rounded-full border border-emerald-200/70 bg-background/70 px-3 py-1 text-sm dark:border-emerald-900/40">
                    Halaman {currentPage} dari {totalPages}
                  </span>

                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= totalPages}
                    onClick={() =>
                      setCurrentPage((page) =>
                        Math.min(totalPages, page + 1)
                      )
                    }
                  >
                    Berikutnya
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Dialog Tambah / Edit Soal */}
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-emerald-200/70 dark:border-emerald-900/50">
          {draft && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-400 to-emerald-500"
              />

              <DialogHeader>
                <DialogTitle>
                  {draft.id ? "Edit Soal" : "Tambah Soal Baru"}
                </DialogTitle>

                <DialogDescription>
                  Isi rincian pertanyaan, pilihan jawaban, dan pembahasan.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label>Kategori Mata Pelajaran</Label>

                  <Select
                    value={draft.category}
                    onValueChange={(v) =>
                      setDraft({ ...draft, category: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>

                    <SelectContent>
                      {categories.length > 0 ? (
                        categories.map((c) => (
                          <SelectItem key={c.id} value={c.name}>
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

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label>Jenis Soal</Label>
                    <Select
                      value={draft.question_type}
                      onValueChange={(v) =>
                        setDraft({
                          ...draft,
                          question_type: v as ComplexQuestionType,
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pilihan_ganda">
                          Pilihan Ganda
                        </SelectItem>
                        <SelectItem value="kompleks_benar_salah">
                          Kompleks Benar/Salah
                        </SelectItem>
                        <SelectItem value="kompleks_jawaban_ganda">
                          Kompleks Jawaban Ganda
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Level TKA</Label>
                    <Select
                      value={
                        typeof draft.level === "number"
                          ? String(draft.level)
                          : "none"
                      }
                      onValueChange={(v) =>
                        setDraft({
                          ...draft,
                          level: v === "none" ? null : Number(v),
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Belum diisi" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Belum diisi</SelectItem>
                        {[1, 2, 3, 4, 5].map((level) => (
                          <SelectItem key={level} value={String(level)}>
                            Level {level}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="q-indicator">Indikator</Label>
                    <Input
                      id="q-indicator"
                      placeholder="cth. Menentukan pecahan senilai"
                      value={draft.indicator}
                      onChange={(e) =>
                        setDraft({ ...draft, indicator: e.target.value })
                      }
                    />
                  </div>
                </div>

                {draft.question_type === "kompleks_benar_salah" && (
                  <p className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs leading-relaxed text-sky-800 dark:text-sky-300">
                    Soal Benar/Salah: tulis tepat 3 pernyataan dan kunci
                    Benar/Salah tiap pernyataan. Soal dihitung benar bila
                    ketiga pernyataan benar semua.
                  </p>
                )}

                {draft.question_type === "kompleks_jawaban_ganda" && (
                  <p className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs leading-relaxed text-sky-800 dark:text-sky-300">
                    Soal Jawaban Ganda: isi pilihan A–D seperti biasa, lalu
                    centang semua jawaban yang benar di bawah (minimal 2).
                    Soal dihitung benar bila pilihanmu persis sama dengan
                    kunci.
                  </p>
                )}

                <div className="space-y-2">
                  <Label htmlFor="q-text">Teks Pertanyaan</Label>

                  <textarea
                    id="q-text"
                    className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    placeholder="Tuliskan pertanyaan soal di sini..."
                    value={draft.question_text}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        question_text: e.target.value,
                      })
                    }
                  />

                  <FieldError message={errs.question_text} />
                  <SymbolWarning values={[draft.question_text]} />
                </div>

                {draft.question_type === "kompleks_benar_salah" && (
                  <div className="space-y-3 rounded-2xl border border-border bg-muted/20 p-3">
                    {(
                      [
                        ["statement1", "statementKey1"],
                        ["statement2", "statementKey2"],
                        ["statement3", "statementKey3"],
                      ] as const
                    ).map(([textKey, keyKey], index) => (
                      <div
                        key={textKey}
                        className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px]"
                      >
                        <div className="space-y-1.5">
                          <Label htmlFor={`stmt-${index + 1}`}>
                            Pernyataan {index + 1}
                          </Label>
                          <Input
                            id={`stmt-${index + 1}`}
                            value={draft[textKey]}
                            onChange={(e) =>
                              updateStatementText(
                                (index + 1) as 1 | 2 | 3,
                                e.target.value
                              )
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Kunci</Label>
                          <Select
                            value={draft[keyKey]}
                            onValueChange={(v) =>
                              updateStatementKey((index + 1) as 1 | 2 | 3, v)
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="Benar">Benar</SelectItem>
                              <SelectItem value="Salah">Salah</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <FieldError message={errs.complex} />

                {draft.question_type !== "kompleks_benar_salah" && (
                  <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="opt-a">Pilihan A</Label>
                    <Input
                      id="opt-a"
                      value={draft.optionA}
                      onChange={(e) =>
                        setDraft({ ...draft, optionA: e.target.value })
                      }
                    />
                    <FieldError message={errs.optionA} />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="opt-b">Pilihan B</Label>
                    <Input
                      id="opt-b"
                      value={draft.optionB}
                      onChange={(e) =>
                        setDraft({ ...draft, optionB: e.target.value })
                      }
                    />
                    <FieldError message={errs.optionB} />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="opt-c">Pilihan C</Label>
                    <Input
                      id="opt-c"
                      value={draft.optionC}
                      onChange={(e) =>
                        setDraft({ ...draft, optionC: e.target.value })
                      }
                    />
                    <FieldError message={errs.optionC} />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="opt-d">Pilihan D</Label>
                    <Input
                      id="opt-d"
                      value={draft.optionD}
                      onChange={(e) =>
                        setDraft({ ...draft, optionD: e.target.value })
                      }
                    />
                    <FieldError message={errs.optionD} />
                  </div>
                </div>

                <FieldError message={errs.options} />

                <SymbolWarning
                  values={[
                    draft.optionA,
                    draft.optionB,
                    draft.optionC,
                    draft.optionD,
                  ]}
                />
                  </>
                )}

                {draft.question_type === "pilihan_ganda" && (
                  <div className="space-y-2">
                    <Label>Kunci Jawaban Benar</Label>

                    <Select
                      value={draft.correct_answer}
                      onValueChange={(v) =>
                        setDraft({ ...draft, correct_answer: v })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>

                      <SelectContent>
                        <SelectItem value="A">Opsi A</SelectItem>
                        <SelectItem value="B">Opsi B</SelectItem>
                        <SelectItem value="C">Opsi C</SelectItem>
                        <SelectItem value="D">Opsi D</SelectItem>
                      </SelectContent>
                    </Select>

                    <FieldError message={errs.correct_answer} />
                  </div>
                )}

                {draft.question_type === "kompleks_jawaban_ganda" && (
                  <div className="space-y-2">
                    <Label>Jawaban yang Benar (pilih semua)</Label>
                    <div className="grid gap-2 sm:grid-cols-4">
                      {["A", "B", "C", "D"].map((id) => (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-semibold"
                        >
                          <input
                            type="checkbox"
                            checked={draft.multiCorrect.includes(id)}
                            onChange={() =>
                              setDraft({
                                ...draft,
                                multiCorrect: draft.multiCorrect.includes(id)
                                  ? draft.multiCorrect.filter(
                                      (item) => item !== id
                                    )
                                  : [...draft.multiCorrect, id],
                              })
                            }
                            className="h-4 w-4 cursor-pointer accent-emerald-600"
                          />
                          Opsi {id}
                        </label>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Minimal 2 jawaban benar, dan tidak semua pilihan
                      boleh benar.
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="q-exp">Pembahasan (Opsional)</Label>

                  <textarea
                    id="q-exp"
                    className="flex min-h-[70px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    placeholder="Penjelasan ringkas kunci jawaban..."
                    value={draft.explanation}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        explanation: e.target.value,
                      })
                    }
                  />
                  <SymbolWarning values={[draft.explanation]} />
                </div>

                <QuestionImageField
                  idPrefix="q-image"
                  imageUrl={draft.image_url}
                  imageAlt={draft.image_alt}
                  onChange={(patch) =>
                    setDraft({
                      ...draft,
                      image_url: patch.image_url ?? "",
                      image_alt: patch.image_alt ?? "",
                    })
                  }
                  error={errs.image ?? null}
                />
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setDraft(null)}
                  disabled={saving}
                >
                  Batal
                </Button>

                <Button
                  onClick={save}
                  disabled={saving}
                  className="shadow-lg shadow-emerald-700/20"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Simpan Soal"
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Konfirmasi Hapus Satu Soal */}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Hapus Soal?"
        description="Soal ini akan dihapus permanen dari Bank Soal Supabase."
        destructive
        confirmLabel="Hapus Permanen"
        onConfirm={handleDelete}
      />

      {/* Konfirmasi Hapus Massal */}
      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={(o) => !bulkDeleting && setBulkDeleteOpen(o)}
        title="Hapus Soal Terpilih?"
        description={`Kamu akan menghapus ${selectedIds.length} soal secara permanen dari Bank Soal. Tindakan ini tidak dapat dibatalkan.`}
        destructive
        confirmLabel={
          bulkDeleting ? "Menghapus..." : "Hapus Semua Terpilih"
        }
        onConfirm={handleBulkDelete}
      />
    </div>
  );
}

