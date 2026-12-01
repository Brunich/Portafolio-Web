// Bitácora de cambios. Cada corrección guarda qué celdas tocó (antes y después) por número de fila
// original, así se puede deshacer una sola sin perder las demás y exportar el rastro completo.
export type Edit = [id: number, col: number, before: string, after: string];
export type Op = {
 n: number; key: string; from: 'auto' | 'recipe';
 title: [string, string]; text: [string, string];
 edits: Edit[]; drops: number[]; at: string; on: boolean;
};
export type Draft = Omit<Op, 'n' | 'at' | 'on'>;
export type State = { rows: string[][]; ids: number[] };

export const baseState = (base: string[][]): State => ({ rows: base, ids: base.map((_, i) => i) });

// Estado actual = original + cambios activos en orden. Sólo se copian las filas tocadas.
export function materialize(base: string[][], ops: Op[]): State {
 const work = base.slice(), copied = new Uint8Array(base.length), dropped = new Uint8Array(base.length);
 let any = false;
 for (const op of ops) {
  if (!op.on) continue;
  any = true;
  for (const [id, c, , after] of op.edits) { if (!copied[id]) { work[id] = work[id].slice(); copied[id] = 1; } work[id][c] = after; }
  for (const id of op.drops) dropped[id] = 1;
 }
 if (!any) return baseState(base);
 const rows: string[][] = [], ids: number[] = [];
 for (let i = 0; i < work.length; i++) if (!dropped[i]) { rows.push(work[i]); ids.push(i); }
 return { rows, ids };
}

// Qué hizo una corrección: compara las filas antes y después. Las correcciones conservan el orden,
// así que si faltan filas son las que se quitaron.
export function planFrom(before: State, after: string[][]): { edits: Edit[]; drops: number[]; ids: number[] } {
 const edits: Edit[] = [], drops: number[] = [], ids: number[] = [];
 const same = (a: string[], b: string[]) => a === b || (a.length === b.length && a.every((v, k) => v === b[k]));
 let j = 0;
 for (let i = 0; i < before.rows.length; i++) {
  const a = before.rows[i], b = after[j], id = before.ids[i];
  const kept = after.length - j >= before.rows.length - i || (b !== undefined && same(a, b));
  if (!kept || b === undefined) { drops.push(id); continue; }
  if (a !== b) for (let c = 0; c < Math.max(a.length, b.length); c++) if ((a[c] ?? '') !== (b[c] ?? '')) edits.push([id, c, a[c] ?? '', b[c] ?? '']);
  ids.push(id); j++;
 }
 return { edits, drops, ids };
}

export const touchedRows = (op: Pick<Op, 'edits' | 'drops'>) => new Set([...op.edits.map(e => e[0]), ...op.drops]).size;

// Para pintar en la tabla lo que cambió: celda → valor original.
export function changedCells(ops: Op[]): Map<string, string> {
 const m = new Map<string, string>();
 ops.forEach(op => { if (op.on) op.edits.forEach(([id, c, before]) => { const k = `${id},${c}`; if (!m.has(k)) m.set(k, before); }); });
 return m;
}

const status = (op: Op, es: boolean) => op.on ? (es ? 'aplicado' : 'applied') : (es ? 'deshecho' : 'undone');
const origin = (op: Op, es: boolean) => op.from === 'recipe' ? (es ? 'receta' : 'recipe') : (es ? 'clic' : 'click');

// La bitácora como tabla: una fila por celda cambiada o fila quitada.
export function logRows(ops: Op[], headers: string[], base: string[][], es: boolean, line0 = 2): string[][] {
 const lineOf = (id: number) => id + line0;
 const head = es ? ['paso', 'hora', 'accion', 'origen', 'estado', 'fila_original', 'columna', 'antes', 'despues']
  : ['step', 'time', 'action', 'source', 'status', 'source_row', 'column', 'before', 'after'];
 const L = es ? 0 : 1;
 const body = ops.flatMap(op => [
  ...op.edits.map(([id, c, b, a]) => [String(op.n), op.at, op.text[L], origin(op, es), status(op, es), String(lineOf(id)), headers[c] ?? '', b, a]),
  ...op.drops.map(id => [String(op.n), op.at, op.text[L], origin(op, es), status(op, es), String(lineOf(id)), es ? '(fila completa)' : '(whole row)', base[id]?.join(' | ') ?? '', '']),
 ]);
 return [head, ...body];
}

// La misma bitácora en texto, para pegar en un correo o en el reporte del día.
export function logText(ops: Op[], headers: string[], file: string, es: boolean, left: string[] = [], line0 = 2): string {
 const lineOf = (id: number) => id + line0;
 const L = es ? 0 : 1, out: string[] = [];
 out.push(es ? `Bitácora de limpieza · ${file}` : `Cleaning log · ${file}`, '');
 if (!ops.length) out.push(es ? 'Sin cambios: el archivo se exportó como llegó.' : 'No changes: the file was exported as received.');
 ops.forEach(op => {
  const k = touchedRows(op);
  out.push(`${op.n}. [${op.at}] ${op.text[L]} — ${k} ${es ? (k === 1 ? 'fila' : 'filas') : (k === 1 ? 'row' : 'rows')} · ${origin(op, es)} · ${status(op, es)}`);
  op.edits.slice(0, 5).forEach(([id, c, b, a]) => out.push(`   ${es ? 'fila' : 'row'} ${lineOf(id)} · ${headers[c]}: «${b}» → «${a}»`));
  if (op.edits.length > 5) out.push(`   … ${es ? 'y' : 'and'} ${op.edits.length - 5} ${es ? 'celdas más' : 'more cells'}`);
  if (op.drops.length) out.push(`   ${es ? 'filas quitadas' : 'rows removed'}: ${op.drops.slice(0, 20).map(lineOf).join(', ')}${op.drops.length > 20 ? '…' : ''}`);
 });
 if (left.length) out.push('', es ? 'Queda por revisar a mano:' : 'Left to review by hand:', ...left.map(x => `- ${x}`));
 return out.join('\n');
}
