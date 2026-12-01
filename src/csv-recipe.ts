// Receta: las reglas propias y las correcciones de un reporte, guardadas en este navegador.
// Se reconoce por sus columnas (sin importar orden ni mayúsculas) y se aplica sola al abrir el siguiente.
import type { Rule } from './csv-rules.ts';
import type { Issue } from './quality.ts';

export type Recipe = { name: string; columns: string[]; rules: Rule[]; fixes: string[]; saved: string };
type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };

const KEY = 'cuadro-recetas-v1';
const fold = (v: string) => v.trim().toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
export const signature = (headers: string[]) => headers.map(fold).sort().join('|');

// Las correcciones se recuerdan por tipo y columna, no por posición: así sirven en otro archivo.
export function fixKey(issue: Pick<Issue, 'id' | 'column'>, headers: string[]): string {
 const kind = issue.id.replace(/-\d+$/, '');
 return issue.column !== undefined && /-\d+$/.test(issue.id) ? `${kind}:${fold(headers[issue.column] ?? '')}` : kind;
}

export function readRecipes(store: Store | null): Record<string, Recipe> {
 try { const raw = store?.getItem(KEY); const v = raw ? JSON.parse(raw) : {}; return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}
export function findRecipe(store: Store | null, headers: string[]): Recipe | null {
 return readRecipes(store)[signature(headers)] ?? null;
}
// Devuelve false si el navegador no deja guardar (modo privado o almacenamiento lleno).
export function saveRecipe(store: Store | null, recipe: Recipe): boolean {
 try { const all = readRecipes(store); all[signature(recipe.columns)] = recipe; store!.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; }
}
export function dropRecipe(store: Store | null, headers: string[]): boolean {
 try { const all = readRecipes(store); delete all[signature(headers)]; store!.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; }
}
