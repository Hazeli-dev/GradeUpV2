/**
 * Batas waktu muat data halaman siswa.
 *
 * Panggilan Supabase (auth.getUser, query, RPC) tidak punya batas
 * waktu bawaan: pada koneksi yang menggantung, promise-nya bisa
 * tidak pernah selesai sehingga `finally` tidak pernah jalan dan
 * halaman menampilkan skeleton selamanya. Pembungkus ini memaksa
 * kegagalan yang jujur setelah batas waktu, supaya halaman bisa
 * menampilkan pesan + tombol Coba Lagi.
 */

export const LOAD_TIMEOUT_MS = 15_000;

export class LoadTimeoutError extends Error {
  constructor() {
    super("Muat data melewati batas waktu.");
    this.name = "LoadTimeoutError";
  }
}

export function isLoadTimeout(err: unknown): boolean {
  return err instanceof LoadTimeoutError;
}

export async function withTimeout<T>(
  promise: PromiseLike<T>,
  ms: number = LOAD_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new LoadTimeoutError()), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
