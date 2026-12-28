// Supabase/PostgREST devuelve como máximo 1000 filas por consulta. Los espacios grandes (por ejemplo un
// repositorio importado de GitHub) tienen más archivos, así que los leemos por páginas hasta tenerlos todos.
type Page<T> = { data: T[] | null; error: unknown };

export async function fetchAllRows<T>(
  query: (from: number, to: number) => PromiseLike<Page<T>>,
  pageSize = 1000,
): Promise<{ data: T[] | null; error: any }> {
  const rows: T[] = [];
  for (let from = 0; from < 200_000; from += pageSize) {
    const { data, error } = await query(from, from + pageSize - 1);
    if (error) return { data: rows.length ? rows : null, error };
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return { data: rows, error: null };
}
