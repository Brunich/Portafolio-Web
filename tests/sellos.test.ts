import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyVisit, bizFrom, bizLink, emptyCard, pinHash, redeem, slug } from '../src/stamp-logic.ts';
import { chipFor, DEMO, menuLink, readMenu, stripDesc, linkBytes } from '../src/menu-logic.ts';

test('el enlace del chip lleva y trae los datos del negocio', () => {
 const b = { name: 'Café Aurora', goal: 6, prize: 'Un latte', color: '5fcfa9', review: '', wa: '528112345678' };
 const link = bizLink(b, 'https://x.mx');
 assert.match(link, /^https:\/\/x\.mx\/sello\?/);
 const back = bizFrom(new URL(link).search);
 assert.equal(back.name, 'Café Aurora');
 assert.equal(back.goal, 6);
 assert.equal(back.wa, '528112345678');
});

test('la meta se queda entre 3 y 12 y el color raro cae al de fábrica', () => {
 assert.equal(bizFrom('?m=40').goal, 12);
 assert.equal(bizFrom('?m=1').goal, 3);
 assert.equal(bizFrom('?c=zzz').color, '7a4a2a');
});

test('un sello por día, y con la tarjeta llena toca canjear', () => {
 let r = applyVisit(emptyCard(), 3, '2026-09-01');
 assert.equal(r.status, 'new');
 assert.equal(applyVisit(r.card, 3, '2026-09-01').status, 'today');
 r = applyVisit(r.card, 3, '2026-09-02');
 r = applyVisit(r.card, 3, '2026-09-03');
 assert.equal(r.status, 'full');
 assert.equal(r.card.stamps, 3);
 assert.equal(applyVisit(r.card, 3, '2026-09-04').card.stamps, 3);
 const c = redeem(r.card);
 assert.deepEqual([c.stamps, c.rewards, c.visits], [0, 1, 3]);
});

test('el PIN no viaja: sólo una huella que depende del negocio', async () => {
 const a = await pinHash('Café Aurora', '1234');
 assert.match(a, /^[0-9a-f]{10}$/);
 assert.equal(a, await pinHash('cafe aurora', '1234'));
 assert.notEqual(a, await pinHash('Otro', '1234'));
 assert.equal(slug('Tacos Doña Lupe!'), 'tacos-dona-lupe');
});

test('el menú viaja comprimido en el enlace y cabe en un chip', () => {
 const link = menuLink(DEMO, '4', 'https://x.mx');
 const url = new URL(link);
 assert.equal(url.searchParams.get('mesa'), '4');
 assert.deepEqual(readMenu(url.hash), DEMO);
 assert.equal(readMenu('#basura').n, DEMO.n);
 assert.equal(chipFor(100), 'NTAG213');
 assert.equal(chipFor(800), 'NTAG216');
 assert.equal(chipFor(2000), null);
});

test('lo que de verdad cabe en cada chip con el dominio del portafolio', () => {
 const O = 'https://bruno-portfolio-azure.vercel.app';
 const basic = bizLink({ name: 'Café Aurora', goal: 8, prize: 'Un latte', color: 'a894f0', review: '', wa: '528112345678', pin: 'a1b2c3d4e5' }, O);
 assert.equal(chipFor(linkBytes(basic)), 'NTAG213');
 const withReview = bizLink({ name: 'Café Aurora', goal: 8, prize: 'Un latte', color: 'a894f0', review: 'https://g.page/r/CaBcDeFgHiJkEAE/review', wa: '528112345678', pin: 'a1b2c3d4e5' }, O);
 assert.equal(chipFor(linkBytes(withReview)), 'NTAG215');
 assert.equal(chipFor(linkBytes(menuLink(DEMO, '4', O))), null);
 assert.equal(chipFor(linkBytes(menuLink(stripDesc(DEMO), '4', O))), 'NTAG216');
 assert.equal(readMenu(new URL(menuLink(stripDesc(DEMO), '', O)).hash).s[0][1][0][2], '');
});

test('la tarjeta que sale por defecto en /nfc cabe en el chip más barato, y una copia local se detecta', async () => {
 const { isLocalLink } = await import('../src/chip.ts');
 const O = 'https://bruno-portfolio-azure.vercel.app';
 const def = bizLink({ name: 'Café Aurora', goal: 8, prize: 'Un café de la casa', color: '8f7cf0', review: '', wa: '' }, O);
 assert.equal(chipFor(linkBytes(def)), 'NTAG213');
 // Los acentos cuentan doble en UTF-8 y los espacios triple al codificarse: un premio largo ya pide NTAG215.
 const long = bizLink({ name: 'Taquería Los Compadres del Norte', goal: 10, prize: 'Orden de tacos al pastor con refresco', color: '8f7cf0', review: '', wa: '528112345678' }, O);
 assert.equal(chipFor(linkBytes(long)), 'NTAG215');
 assert.equal(isLocalLink(bizLink(bizFrom(''), 'http://127.0.0.1:5173')), true);
 assert.equal(isLocalLink(def), false);
});

// ---------- Sellito: antitrampa, canje, panel y configuración ----------
import * as S from '../src/sellos-logic.ts';

const T0 = new Date(2026, 10, 16, 15, 0).getTime();
const fresh = () => S.newStore(T0);
const cust = (s: S.Store, id: string) => s.customers.find(c => c.id === id)!;

test('los datos de ejemplo salen iguales siempre y no tienen eventos del futuro', () => {
 const a = S.seedHistory(T0), b = S.seedHistory(T0);
 assert.deepEqual(a.events, b.events);
 assert.ok(a.events.length > 300);
 assert.ok(a.events.every(e => e.at <= T0));
 assert.equal(S.visitsByDay(a.events, T0).length, 28);
});

test('un sello necesita el código del cajero y respeta la ventana de horas', () => {
 let s = fresh();
 const code = S.currentCode(s.config.name, T0);
 const bad = S.enterCode(s, 'mariana', code === '0000' ? '1111' : '0000', T0);
 assert.equal(bad.result, 'codigo');
 assert.equal(cust(bad.store, 'mariana').stamps, 6);
 const ok = S.enterCode(s, 'mariana', code, T0);
 assert.equal(ok.result, 'ok');
 assert.equal(cust(ok.store, 'mariana').stamps, 7);
 // Otro intento a las 2 h: la ventana de 6 h lo rechaza y dice cuánto falta.
 const again = S.enterCode(ok.store, 'mariana', S.currentCode(s.config.name, T0 + 2 * S.HOUR), T0 + 2 * S.HOUR);
 assert.equal(again.result, 'ventana');
 assert.equal(again.waitMs, 4 * S.HOUR);
 assert.equal(cust(again.store, 'mariana').stamps, 7);
 // Pasada la ventana vuelve a sumar.
 const later = T0 + 6 * S.HOUR;
 assert.equal(S.enterCode(ok.store, 'mariana', S.currentCode(s.config.name, later), later).result, 'ok');
 s = ok.store;
 assert.equal(s.events.at(-1)?.kind, 'sello');
});

test('el código rota cada 30 s, acepta el anterior y no otro', () => {
 const k = 'El Cerro', t = T0 - (T0 % S.CODE_STEP) + 5000;
 const now = S.currentCode(k, t), prev = S.currentCode(k, t - S.CODE_STEP), old = S.currentCode(k, t - 3 * S.CODE_STEP);
 assert.equal(S.codeOk(k, now, t), true);
 assert.equal(S.codeOk(k, prev, t), true);
 if (old !== now && old !== prev) assert.equal(S.codeOk(k, old, t), false);
 assert.equal(S.codeOk(k, '12', t), false);
 assert.equal(S.codeOk(k, 'abcd', t), false);
});

test('tres códigos malos seguidos bloquean un minuto, aunque el cuarto sea el bueno', () => {
 let s = fresh();
 const good = S.currentCode(s.config.name, T0), wrong = good === '1234' ? '4321' : '1234';
 for (let i = 0; i < 3; i++) { const r = S.enterCode(s, 'mariana', wrong, T0 + i * 1000); s = r.store; assert.equal(r.result, 'codigo'); }
 const locked = S.enterCode(s, 'mariana', good, T0 + 4000);
 assert.equal(locked.result, 'bloqueo');
 assert.equal(cust(locked.store, 'mariana').stamps, 6);
 const free = T0 + S.LOCK_MS + 3000;
 assert.equal(S.enterCode(locked.store, 'mariana', S.currentCode(s.config.name, free), free).result, 'ok');
});

test('los rechazos quedan registrados con su motivo', () => {
 const s = fresh(), n = s.events.length;
 const r = S.tapChip(cust(s, 'mariana') && { ...s, customers: s.customers.map(c => c.id === 'mariana' ? { ...c, lastAt: T0 - S.HOUR } : c) }, 'mariana', T0);
 assert.equal(r.verdict.ok, false);
 assert.equal(r.store.events.length, n + 1);
 assert.equal(r.store.events.at(-1)?.why, 'ventana');
 assert.equal(S.tapChip(s, 'mariana', T0).verdict.ok, true);
});

test('tarjeta llena: pedir el canje, confirmarlo y empezar una nueva', () => {
 let s = fresh();
 assert.equal(cust(s, 'diego').stamps, 8);
 assert.equal(S.canStamp(cust(s, 'diego'), T0, s.config).ok, false);
 assert.equal(S.confirmRedeem(s, 'diego', T0), s, 'sin pedido del cliente el cajero no canjea');
 const before = S.cardStats(s.events);
 s = S.requestRedeem(s, 'diego', T0);
 assert.equal((S.canStamp(cust(s, 'diego'), T0, s.config) as { why: string }).why, 'pedido');
 s = S.confirmRedeem(s, 'diego', T0 + 60_000);
 const d = cust(s, 'diego');
 assert.deepEqual([d.stamps, d.rewards, d.asked], [0, 1, false]);
 const after = S.cardStats(s.events);
 assert.equal(after.delivered, before.delivered + 1);
 assert.equal(after.pending, before.pending - 1);
});

test('completar la tarjeta suma una llena y la deja pendiente de entrega', () => {
 const s0 = fresh(), before = S.cardStats(s0.events);
 let s = s0, t = T0;
 for (let i = 0; i < 2; i++) { t += 7 * S.HOUR; s = S.enterCode(s, 'mariana', S.currentCode(s.config.name, t), t).store; }
 assert.equal(cust(s, 'mariana').stamps, 8);
 const after = S.cardStats(s.events);
 assert.equal(after.filled, before.filled + 1);
 assert.equal(after.pending, before.pending + 1);
});

test('el panel cuenta visitas, nuevos contra los que volvieron y hora pico sobre los eventos', () => {
 const d = (day: number, h: number) => new Date(2026, 10, day, h).getTime();
 const ev = (id: string, at: number, cust: string): S.Ev => ({ id, at, kind: 'sello', cust, name: cust, n: 1 });
 const evs = [ev('1', d(1, 9), 'a'), ev('2', d(10, 14), 'a'), ev('3', d(10, 14), 'b'), ev('4', d(16, 14), 'a'), ev('5', d(16, 14), 'c'), ev('6', d(16, 20), 'b')];
 const now = d(16, 22);
 const byDay = S.visitsByDay(evs, now);
 assert.equal(byDay.at(-1)?.n, 3);
 assert.equal(byDay.reduce((a, x) => a + x.n, 0), 6);
 const c = S.customersIn(evs, now, 28);
 assert.deepEqual(c, { nuevos: 3, volvieron: 0, total: 3 });
 const c2 = S.customersIn(evs, now, 7);
 assert.equal(c2.total, 3); // a, b, c vinieron esta semana
 assert.equal(c2.volvieron, 1); // sólo a ya había venido antes de la ventana; b y c son nuevos
 assert.equal(S.peakHour(S.hoursHist(evs, now)).hour, 14);
 const w = S.weekly(evs, now);
 assert.equal(w.length, 4);
 assert.equal(w[3].nuevos + w[3].volvieron, 3);
});

test('la configuración se limpia y las tarjetas en curso toman la meta nueva', () => {
 const n = S.normalizeConfig({ name: '  ', goal: 99, color: 'zz', prize: '', windowH: 5 });
 assert.deepEqual(n, { name: 'El Cerro', color: '7a4a2a', goal: 12, prize: 'Postre de la casa', windowH: 6 });
 assert.equal(S.normalizeConfig({ goal: 2 }).goal, 6);
 assert.equal(S.normalizeConfig({ color: '#E3A26F' }).color, 'e3a26f');
 let s = fresh();
 s = S.applyConfig(s, { name: 'Café Luz', goal: 6, prize: 'Un latte', color: 'e3a26f', windowH: 4 }, T0);
 assert.equal(s.config.name, 'Café Luz');
 assert.equal(cust(s, 'mariana').goal, 6);
 assert.equal(cust(s, 'mariana').stamps, 6, 'quien llevaba 6 queda con la tarjeta llena');
 assert.equal(cust(s, 'diego').stamps, 8, 'la tarjeta que ya estaba llena no se toca');
 assert.equal(cust(s, 'diego').goal, 8);
});

test('la tinta de la tarjeta alcanza contraste AA con cualquier color de la paleta', () => {
 for (const c of S.SWATCHES) assert.ok(S.contrast(c, S.inkFor(c)) >= 4.5, c);
 assert.equal(S.stampCols(6), 3);
 assert.equal(S.stampCols(12), 6);
});

test('lo guardado roto o de otra versión se descarta y la sesión sigue', () => {
 const ok = fresh();
 assert.equal(S.parseStore(JSON.stringify(ok), T0).customers.length, ok.customers.length);
 assert.equal(S.parseStore('{"v":99}', T0).v, S.SCHEMA);
 assert.equal(S.parseStore('basura', T0).customers[0].id, 'mariana');
 assert.equal(S.parseStore(null, T0).config.name, 'El Cerro');
});
