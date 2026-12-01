// Hilo aparte para archivos grandes: la página sigue respondiendo mientras se revisan 100 000 filas.
// El original llega una sola vez; después sólo viajan la bitácora y las reglas.
import { runJob } from './csv-engine.ts';
import type { Job } from './csv-engine.ts';

type In = ({ t: 'load' } & Pick<Job, 'headers' | 'base' | 'hint' | 'line0'>) | ({ t: 'run'; seq: number } & Omit<Job, 'headers' | 'base' | 'hint' | 'line0'>);
let file: Pick<Job, 'headers' | 'base' | 'hint' | 'line0'> = { headers: [], base: [] };
const out = self as unknown as { postMessage(m: unknown): void };

self.onmessage = (e: MessageEvent<In>) => {
 const m = e.data;
 if (m.t === 'load') { file = { headers: m.headers, base: m.base, hint: m.hint, line0: m.line0 }; return; }
 try { out.postMessage({ seq: m.seq, ...runJob({ ...file, ops: m.ops, rules: m.rules, today: m.today, fix: m.fix }) }); }
 catch (err) { out.postMessage({ seq: m.seq, error: err instanceof Error ? err.message : String(err) }); }
};
