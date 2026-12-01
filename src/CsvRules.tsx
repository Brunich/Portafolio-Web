import { useState } from 'react';
import type { Col } from './csv-engine';
import { RULE_OPS, needsValue, proposeRule, ruleProblem, ruleText } from './csv-rules';
import type { Rule, RuleOp } from './csv-rules';
import type { Recipe } from './csv-recipe';

// Reglas propias y receta. La receta es lo que el analista ya decidió una vez: no repetirlo cada mañana.
type Props = {
 lang: 'es' | 'en'; headers: string[]; cols: Col[]; rules: Rule[]; failing: Record<string, number>;
 onRules: (r: Rule[]) => void; fixes: number; recipe: Recipe | null; applied: boolean; fileName: string;
 onSave: (name: string, withFixes: boolean) => boolean; onForget: () => void;
};
let seq = 0;

export default function CsvRules({ lang, headers, cols, rules, failing, onRules, fixes, recipe, applied, fileName, onSave, onForget }: Props) {
 const es = lang === 'es', t = (a: string, b: string) => es ? a : b;
 const OPS: Record<RuleOp, string> = { gt: '>', gte: '≥', lt: '<', lte: '≤', between: t('entre', 'between'), oneOf: t('uno de…', 'one of…'), notBlank: t('no vacío', 'not blank'), pattern: t('con forma', 'shaped like'), unique: t('sin repetidos', 'no repeats') };
 const first = (c: number) => { const p = cols[c]; return p ? proposeRule(p.kind, p.top, p.min) : { op: 'notBlank' as RuleOp }; };
 const [col, setCol] = useState(0);
 const [draft, setDraft] = useState<Pick<Rule, 'op' | 'value' | 'value2'>>(() => first(0));
 const [err, setErr] = useState('');
 const [name, setName] = useState('');
 const [withFixes, setWithFixes] = useState(true);
 const [saved, setSaved] = useState<'' | 'ok' | 'fail'>('');
 // Plegado salvo que el archivo ya traiga reglas de una receta: lo esencial es la revisión y la tabla.
 const [startOpen] = useState(rules.length > 0);

 const pick = (c: number) => { setCol(c); setDraft(first(c)); setErr(''); };
 function add() {
  const rule: Rule = { id: `r${Date.now().toString(36)}${++seq}`, column: headers[col], ...draft };
  const problem = ruleProblem(rule, headers);
  if (problem) { setErr(problem === 'value2' ? t('Falta el segundo valor.', 'The second value is missing.') : rule.op === 'pattern' ? t('Forma no válida: # dígito, A letra.', 'Invalid pattern: # digit, A letter.') : t('Valor no válido: número, fecha, «hoy» o columna.', 'Invalid value: number, date, “today” or column.')); return; }
  onRules([...rules, rule]); setErr(''); setSaved('');
 }
 const hint = draft.op === 'pattern' ? t('Q-#### · # dígito, A letra', 'Q-#### · # digit, A letter') : draft.op === 'oneOf' ? t('separados por coma', 'comma separated') : t('número, fecha, hoy o columna', 'number, date, today or column');
 const defaultName = fileName.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ');

 const failingTotal = rules.filter(r => failing[r.id]).length;
 return <details className="rl wb-fold" open={startOpen} aria-label={t('Reglas propias', 'Your rules')}>
  <summary><span className="wb-fold-title">{t('Reglas propias', 'Your rules')}</span><span className="wb-fold-sum">{rules.length ? t(`${rules.length} ${rules.length === 1 ? 'regla' : 'reglas'}${failingTotal ? ` · ${failingTotal} con faltas` : ''}`, `${rules.length} rule${rules.length === 1 ? '' : 's'}${failingTotal ? ` · ${failingTotal} failing` : ''}`) : t('ninguna', 'none')}{applied && recipe ? t(` · receta «${recipe.name}»`, ` · recipe “${recipe.name}”`) : ''}</span></summary>
  <div className="rl-build">
   <label><span>{t('Columna', 'Column')}</span><select value={col} onChange={e => pick(Number(e.target.value))}>{headers.map((h, i) => <option key={i} value={i}>{h}</option>)}</select></label>
   <label><span>{t('Condición', 'Condition')}</span><select value={draft.op} onChange={e => { const op = e.target.value as RuleOp; setDraft(d => ({ ...d, op })); setErr(''); }}>{RULE_OPS.map(op => <option key={op} value={op}>{OPS[op]}</option>)}</select></label>
   {needsValue(draft.op) && <label className="rl-val"><span>{draft.op === 'between' ? t('De', 'From') : t('Valor', 'Value')}</span><input value={draft.value ?? ''} list="rl-refs" placeholder={hint} onChange={e => setDraft(d => ({ ...d, value: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') add(); }}/></label>}
   {draft.op === 'between' && <label className="rl-val"><span>{t('A', 'To')}</span><input value={draft.value2 ?? ''} list="rl-refs" onChange={e => setDraft(d => ({ ...d, value2: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') add(); }}/></label>}
   <datalist id="rl-refs"><option value={t('hoy', 'today')}/>{headers.filter((_, i) => i !== col).map(h => <option key={h} value={h}/>)}</datalist>
   <button className="dw-primary" onClick={add}>{t('Agregar regla', 'Add rule')}</button>
  </div>
  {err && <p className="rl-err" role="alert">{err}</p>}
  {rules.length > 0 && <ul className="rl-list">{rules.map(r => {
   const bad = failing[r.id] ?? 0;
   return <li key={r.id}><code>{ruleText(r, es)}</code><span className={bad ? 'rl-bad' : 'rl-ok'}>{bad ? t(`${bad.toLocaleString('es-MX')} ${bad === 1 ? 'fila no cumple' : 'filas no cumplen'}`, `${bad.toLocaleString('en-US')} ${bad === 1 ? 'row fails' : 'rows fail'}`) : t('se cumple', 'passes')}</span>
    <button className="rl-x" onClick={() => { onRules(rules.filter(x => x.id !== r.id)); setSaved(''); }} aria-label={t(`Quitar regla ${ruleText(r, es)}`, `Remove rule ${ruleText(r, es)}`)}>×</button></li>;
  })}</ul>}
  <div className="rl-recipe">
   {applied && recipe ? <p role="status">{t(`Receta «${recipe.name}» aplicada: ${recipe.rules.length} ${recipe.rules.length === 1 ? 'regla' : 'reglas'}, ${recipe.fixes.length} ${recipe.fixes.length === 1 ? 'corrección' : 'correcciones'}.`, `Recipe “${recipe.name}” applied: ${recipe.rules.length} rule${recipe.rules.length === 1 ? '' : 's'}, ${recipe.fixes.length} fix${recipe.fixes.length === 1 ? '' : 'es'}.`)}</p>
    : <p>{t(`Receta: se aplica sola a archivos con estas ${headers.length} columnas.`, `Recipe: applies itself to files with these ${headers.length} columns.`)}</p>}
   <div className="rl-save">
    <label><span>{t('Nombre', 'Name')}</span><input value={name} placeholder={recipe?.name ?? defaultName} onChange={e => setName(e.target.value)}/></label>
    <label className="rl-check"><input type="checkbox" checked={withFixes} onChange={e => setWithFixes(e.target.checked)}/>{t(`incluir correcciones (${fixes})`, `include fixes (${fixes})`)}</label>
    <button onClick={() => setSaved(onSave(name.trim() || recipe?.name || defaultName, withFixes) ? 'ok' : 'fail')} disabled={!rules.length && !(withFixes && fixes)}>{recipe ? t('Actualizar receta', 'Update recipe') : t('Guardar receta', 'Save recipe')}</button>
    {recipe && <button className="dw-link" onClick={() => { onForget(); setSaved(''); }}>{t('Olvidar receta', 'Forget recipe')}</button>}
   </div>
   {saved === 'ok' && <p className="rl-done" role="status">{t('Guardada en este navegador.', 'Saved in this browser.')}</p>}
   {saved === 'fail' && <p className="rl-err" role="alert">{t('No se pudo guardar: almacenamiento bloqueado o lleno.', 'Could not save: storage blocked or full.')}</p>}
  </div>
 </details>;
}
