
import { exams } from "@/data/exams";
import { questions } from "@/data/questions";
import { delay } from "./delay";
import { supabase } from "@/lib/supabase";

import type {
  Category,
  Course,
  ExamPackage,
  Question,
} from "@/types";

interface SupabaseCourseRow {
  id: string;
  title: string;
  description: string | null;
  category: string;
  level: Course["level"] | null;
  instructor: string | null;
  premium: boolean | null;
  status: Course["status"];
  thumbnail: string | null;
}

interface SupabaseExamPackageRow {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  level: string | null;
  difficulty: string | null;
  duration_minutes: number | null;
  total_questions: number | null;
  question_count: number | null;
  premium: boolean | null;
  status: string | null;
}


/** Coba ulang terbatas untuk kegagalan transien jaringan/Supabase. */
async function withRetry<T>(fn: () => PromiseLike<T> & Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try { return await fn(); } catch (err) {
      lastError = err;
      if (i < attempts - 1) await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    }
  }
  throw lastError;
}

export type CatalogCourse = Course & {
  lessonCount: number;
};

/**
 * Jumlah pelajaran terbit per kursus, satu panggilan RPC untuk seluruh
 * katalog. RLS menyembunyikan pelajaran kursus Premium dari anon dan
 * siswa non-Premium, jadi hitungan harus dari server. Gagal diam-diam:
 * peta kosong, kartu menyembunyikan label pelajaran.
 */
export async function fetchLessonCounts(): Promise<Map<string, number>> {
  try {
    const { data, error } = await supabase.rpc(
      "get_course_lesson_counts"
    );

    if (error) throw error;

    const counts = new Map<string, number>();

    for (const row of (data ?? []) as Array<{
      course_id: string;
      lesson_count: number;
    }>) {
      counts.set(row.course_id, Number(row.lesson_count) || 0);
    }

    return counts;
  } catch (err) {
    console.error("Gagal mengambil jumlah pelajaran:", err);
    return new Map();
  }
}

/**
 * Memetakan data kursus dari Supabase.
 */
function mapSupabaseCourse(
  row: SupabaseCourseRow,
  lessonCounts: Map<string, number>
): CatalogCourse {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    // Kategori kosong/null/whitespace dipertahankan sebagai "" (bukan
    // diganti "Umum") supaya filter katalog bisa menampilkannya sebagai
    // opsi "Tanpa kategori"; label tampil di kartu memakai fallback-nya.
    category: row.category?.trim() ?? "",
    level: (row.level?.trim() || "Umum") as CatalogCourse["level"],
    instructor: row.instructor || "GradeUp",
    premium: Boolean(row.premium),
    status: row.status,
    thumbnail: row.thumbnail ?? "from-emerald-500 to-teal-600",
    lessonCount: lessonCounts.get(row.id) ?? 0,
    lessons: [],
    objectives: [],
    duration: 0,
    students: 0,
    rating: 0,
  };
}

/**
 * Mengambil seluruh katalog kursus yang sudah diterbitkan.
 */
export async function listCourses(): Promise<CatalogCourse[]> {
  const lessonCountsPromise = fetchLessonCounts();

  const { data, error } = await withRetry(async () => {
    const result = await supabase
    .from("courses")
    .select(`
      id,
      title,
      description,
      category,
      level,
      instructor,
      premium,
      status,
      thumbnail
    `)
    .eq("status", "Published")
    .order("created_at", { ascending: false })
    .limit(500);
    if (result.error) throw result.error;
    return result;
  }).catch((err) => ({ data: null, error: err }));

  if (error) {
    console.error("Gagal mengambil katalog kursus:", error);
    throw error;
  }

  const lessonCounts = await lessonCountsPromise;

  return ((data ?? []) as unknown as SupabaseCourseRow[]).map((row) =>
    mapSupabaseCourse(row, lessonCounts)
  );
}

/**
 * Mengambil detail kursus berdasarkan ID dari Supabase.
 */
export async function getCourseById(
  id: string
): Promise<CatalogCourse | undefined> {
  const { data, error } = await supabase
    .from("courses")
    .select(`
      id,
      title,
      description,
      category,
      level,
      instructor,
      premium,
      status,
      thumbnail
    `)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("Gagal mengambil detail kursus:", error);
    throw error;
  }

  if (!data) return undefined;

  const lessonCounts = await fetchLessonCounts();

  return mapSupabaseCourse(
    data as unknown as SupabaseCourseRow,
    lessonCounts
  );
}

/**
 * Mengambil paket ujian yang aktif dan sudah diterbitkan.
 *
 * Filter jenjang/kesulitan diterapkan di server dan hasilnya dibatasi
 * (bawaan 10, sesuai yang dirender katalog publik) agar seluruh katalog
 * tidak diunduh hanya untuk menampilkan sepuluh kartu pertama.
 * Semantik filter sama persis dengan filter klien sebelumnya: level
 * kosong tampil sebagai "Umum" dan kesulitan kosong sebagai "Sedang",
 * jadi keduanya ikut cocok saat filter itu dipilih.
 */
export async function listExams(params?: {
  level?: string;
  difficulty?: string;
  /** Filter akses: "gratis" hanya non-Premium, "premium" hanya Premium. */
  access?: "semua" | "gratis" | "premium";
  limit?: number;
}): Promise<ExamPackage[]> {
  let query: any = supabase
    .from("exam_packages")
    .select(`
      id,
      title,
      description,
      category,
      level,
      difficulty,
      duration_minutes,
      total_questions,
      question_count,
      premium,
      status
    `)
    .eq("is_active", true)
    .eq("is_published", true)
    .eq("status", "Published");

  if (params?.level && params.level !== "all") {
    query =
      params.level === "Umum"
        ? query.or('level.eq.Umum,level.is.null,level.eq.""')
        : query.eq("level", params.level);
  }

  if (params?.difficulty && params.difficulty !== "all") {
    query =
      params.difficulty === "Sedang"
        ? query.or('difficulty.eq.Sedang,difficulty.is.null,difficulty.eq.""')
        : query.eq("difficulty", params.difficulty);
  }

  // Filter akses di server: menyaring di klien sesudah limit akan
  // menghilangkan paket gratis yang tidak masuk 10 terbaru.
  if (params?.access === "gratis") {
    query = query.eq("premium", false);
  } else if (params?.access === "premium") {
    query = query.eq("premium", true);
  }

  const { data, error } = await query
    // Gratis dulu agar jalur gratis tidak terkubur Premium terbaru.
    .order("premium", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(params?.limit ?? 10);

  if (error) {
    console.error("Gagal mengambil katalog ujian:", error);
    throw error;
  }

  return ((data ?? []) as SupabaseExamPackageRow[]).map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    category: row.category || "Umum",
    level: (row.level || "Umum") as ExamPackage["level"],
    difficulty: (row.difficulty || "Sedang") as ExamPackage["difficulty"],
    duration: row.duration_minutes ?? 0,
    questionCount: row.total_questions ?? row.question_count ?? 0,
    participants: 0,
    premium: Boolean(row.premium),
    status: "Published",
    questionIds: [],
  }));
}

/**
 * Detail ujian tetap menggunakan sumber data demo sebelumnya.
 */
export async function getExamById(
  id: string
): Promise<ExamPackage | undefined> {
  await delay(250);
  return exams.find((exam) => exam.id === id);
}

/**
 * Kategori katalog publik dibaca dari tabel `categories` agar kategori
 * baru (mis. Pendidikan Agama Islam SD/MI, SMP/MTs, SMA/MA/SMK) langsung
 * muncul di filter tanpa mengubah kode. Bila tabel tidak terbaca publik
 * (RLS) atau kosong, turunkan dari kategori kursus terbit — nilai yang
 * sama persis dengan yang dibandingkan filter katalog — supaya dropdown
 * tidak pernah kosong selama ada materi terbit. Kedua query ringan:
 * kolom seperlunya dan dibatasi eksplisit.
 */
export async function listCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, slug, description, color")
    .order("name")
    .limit(500);

  if (!error && data && data.length > 0) {
    // Nama kategori bisa null/kosong/whitespace/duplikat di tabel:
    // trim, buang yang kosong, dan dedupe agar dropdown tidak pernah
    // berisi opsi berlabel kosong atau kunci ganda. Bila sesudah
    // disaring tidak ada nama tersisa, lanjut ke penurunan dari kursus
    // terbit di bawah, jangan kembalikan daftar kosong berlabel hampa.
    const seen = new Set<string>();
    const namedCategories: Category[] = [];
    for (const row of data as Array<
      Partial<Category> & { name: string | null }
    >) {
      const name = row.name?.trim() ?? "";
      if (name === "" || seen.has(name)) continue;
      seen.add(name);
      namedCategories.push({
        id: row.id ?? name,
        name,
        slug: row.slug?.trim() || name,
        description: row.description ?? "",
        color: row.color ?? "",
      });
    }
    if (namedCategories.length > 0) return namedCategories;
  }

  const { data: courseRows, error: courseError } = await supabase
    .from("courses")
    .select("category")
    .eq("status", "Published")
    .limit(500);

  if (courseError) {
    console.error("Gagal mengambil kategori katalog:", error ?? courseError);
    return [];
  }

  const names = [
    ...new Set(
      ((courseRows ?? []) as Array<{ category: string | null }>)
        .map((row) => row.category?.trim())
        .filter((name): name is string => Boolean(name))
    ),
  ].sort((a, b) => a.localeCompare(b, "id"));

  return names.map((name) => ({
    id: name,
    name,
    slug: name,
    description: "",
    color: "",
  }));
}

/**
 * Fungsi soal tetap dipertahankan.
 */
export async function listQuestions(): Promise<Question[]> {
  await delay();
  return questions;
}

export async function getQuestionsForExam(
  exam: ExamPackage
): Promise<Question[]> {
  await delay(300);

  return exam.questionIds
    .map((id) => questions.find((question) => question.id === id))
    .filter((question): question is Question => Boolean(question));
}

/* ------------------------------------------------------------------ */
/* Pencarian katalog (RPC server, metadata saja)                       */
/* ------------------------------------------------------------------ */

export interface CatalogSearchCourse {
  id: string;
  title: string;
  description: string;
  category: string;
  level: string;
  grade: number | null;
  instructor: string;
  premium: boolean;
  thumbnail: string | null;
  lesson_count: number;
}

export interface CatalogSearchExam {
  id: string;
  title: string;
  description: string;
  category: string;
  subject: string | null;
  level: string;
  grade: number | null;
  difficulty: string;
  duration_minutes: number;
  question_count: number;
  premium: boolean;
}

export interface CatalogSearchResult {
  courses: CatalogSearchCourse[];
  exams: CatalogSearchExam[];
  course_total: number;
  exam_total: number;
  /** Hasil cocok di luar lingkup kelas siswa (hanya hitungan). */
  course_total_other: number;
  exam_total_other: number;
}

export async function searchCatalog(params: {
  query: string;
  kind?: "all" | "courses" | "exams";
  level?: string;
  category?: string;
  difficulty?: string;
  limit?: number;
  /**
   * Lingkup kelas siswa (dashboard): paket ujian kelas persis +
   * materi fase kelasnya. Kosong = semua kelas (publik).
   */
  studentLevel?: string | null;
  studentGrade?: number | null;
}): Promise<CatalogSearchResult> {
  const { data, error } = await supabase.rpc("search_catalog", {
    p_query: params.query,
    p_kind: params.kind ?? "all",
    p_level: params.level && params.level !== "all" ? params.level : null,
    p_category:
      params.category && params.category !== "all" ? params.category : null,
    p_difficulty:
      params.difficulty && params.difficulty !== "all"
        ? params.difficulty
        : null,
    p_limit: params.limit ?? 20,
    p_student_level: params.studentLevel ?? null,
    p_student_grade: params.studentGrade ?? null,
  });
  if (error) throw error;
  const result = (data ?? {}) as Partial<CatalogSearchResult>;
  return {
    courses: result.courses ?? [],
    exams: result.exams ?? [],
    course_total: result.course_total ?? 0,
    exam_total: result.exam_total ?? 0,
    course_total_other: result.course_total_other ?? 0,
    exam_total_other: result.exam_total_other ?? 0,
  };
}

export function searchCourseToCatalogCourse(
  row: CatalogSearchCourse
): CatalogCourse {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    category: row.category?.trim() ?? "",
    level: (row.level?.trim() || "Umum") as Course["level"],
    instructor: row.instructor || "GradeUp",
    premium: Boolean(row.premium),
    status: "Published",
    thumbnail: row.thumbnail ?? "from-emerald-500 to-teal-600",
    lessonCount: row.lesson_count ?? 0,
    lessons: [],
    objectives: [],
    duration: 0,
    students: 0,
    rating: 0,
  };
}

export function searchExamToExamPackage(
  row: CatalogSearchExam
): ExamPackage {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? "",
    category: row.category || "Umum",
    level: (row.level || "Umum") as ExamPackage["level"],
    difficulty: (row.difficulty || "Sedang") as ExamPackage["difficulty"],
    duration: row.duration_minutes ?? 0,
    questionCount: row.question_count ?? 0,
    participants: 0,
    premium: Boolean(row.premium),
    status: "Published",
    questionIds: [],
  };
}
