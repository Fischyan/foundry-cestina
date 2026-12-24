// Společné pomocné funkce modulu Panství.
import { KRAJE_FALLBACK } from "./data.js";

export const MOD = "rise-upira-panstvi";
export const SOCKET = `module.${MOD}`;

/* ------------------------------------------------------------------ */
/* Pomocné funkce                                                       */
/* ------------------------------------------------------------------ */

export const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
export const num = (n, d = 2) => {
  const v = Math.round(Number(n || 0) * 10 ** d) / 10 ** d;
  return v.toLocaleString("cs-CZ", { maximumFractionDigits: d });
};

export function daySeconds() {
  const d = game.time.calendar?.days ?? {};
  return (d.hoursPerDay ?? 24) * (d.minutesPerHour ?? 60) * (d.secondsPerMinute ?? 60);
}
export const period = () => (Number(game.settings.get(MOD, "turnDays")) || 7) * daySeconds();

export function gameDate(t = game.time.worldTime) {
  try {
    const c = game.time.calendar.timeToComponents(t);
    return `${c.dayOfMonth + 1}. ${c.month + 1}. ${c.year}`;
  } catch (e) {
    return String(t);
  }
}

export function partyActors() {
  return game.actors
    .filter((a) => a.type === "character" && a.hasPlayerOwner)
    .sort((a, b) => a.name.localeCompare(b.name, "cs"));
}

export async function roll(formula) {
  const r = await new Roll(String(formula)).evaluate();
  return r.total;
}

/* --- Peníze (stejně jako PJ panel) --- */

export const RATE = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 };
export function purseCp(actor) {
  const c = actor.system.currency ?? {};
  return Object.entries(RATE).reduce((s, [k, r]) => s + (Number(c[k]) || 0) * r, 0);
}
export async function changeMoney(actor, gp) {
  const delta = Math.round(gp * 100);
  if (!delta) return true;
  const c = foundry.utils.deepClone(actor.system.currency ?? {});
  for (const k of Object.keys(RATE)) c[k] = Number(c[k]) || 0;
  if (delta > 0) {
    c.gp += Math.floor(delta / 100);
    c.sp += Math.floor((delta % 100) / 10);
    c.cp += delta % 10;
  } else {
    const need = -delta;
    const total = purseCp(actor);
    if (total < need) return false;
    const loose = c.gp * 100 + c.ep * 50 + c.sp * 10 + c.cp;
    let rest;
    if (loose >= need) rest = loose - need;
    else {
      rest = total - need;
      c.pp = 0;
    }
    c.gp = Math.floor(rest / 100);
    c.ep = 0;
    c.sp = Math.floor((rest % 100) / 10);
    c.cp = rest % 10;
  }
  await actor.update({ "system.currency": c });
  return true;
}

/* --- Kraje z hlavní mapy (regiony s vlajkou world.rupKraj) --- */

export function kraje() {
  const out = foundry.utils.deepClone(KRAJE_FALLBACK);
  for (const sc of game.scenes) {
    for (const r of sc.regions ?? []) {
      const kod = r.getFlag("world", "rupKraj");
      const info = r.getFlag("world", "rupInfo");
      if (!kod) continue;
      out[kod] = {
        nazev: info?.nazev ?? out[kod]?.nazev ?? kod,
        nasobek: Number(info?.nasobek) || out[kod]?.nasobek || 1
      };
    }
  }
  return out;
}


/** Poznámky jen pro PJ: ukládají se do deníku, který hráči nevidí (world settings čtou všichni). */
export const GMNotes = {
  find() {
    return game.journal.find((j) => j.getFlag("world", "rupRole") === "panstvi-pj");
  },
  async ensure() {
    let j = this.find();
    if (j) return j;
    return JournalEntry.create({
      name: "Panství – poznámky PJ",
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
      flags: { world: { rupRole: "panstvi-pj" } }
    });
  },
  list() {
    return this.find()?.getFlag("world", "notes") ?? [];
  },
  async add(text, turn = 0) {
    const j = await this.ensure();
    const l = [{ t: game.time.worldTime, turn, text, gm: true }, ...(j.getFlag("world", "notes") ?? [])].slice(0, 200);
    await j.setFlag("world", "notes", l);
  }
};

/** Dvě události ve světě, které jsou nejblíž k naplnění. Jen pro PJ. */
export function napovedaSveta() {
  try {
    const l = game.modules.get("rise-upira-pj")?.api?.Fronts?.list?.() ?? [];
    const top = [...l].filter((c) => c.value < c.max).sort((a, b) => b.value / b.max - a.value / a.max).slice(0, 2);
    return top.length ? `Nejblíž k naplnění: ${top.map((c) => `${esc(c.name)} (${c.value}/${c.max})`).join(", ")}.` : "";
  } catch (e) {
    console.error(MOD, e);
    return "";
  }
}

/** Upozornění tomu, kdo akci vyvolal (i když ji provádí PJ za hráče přes socket). */
export const Who = { userId: null };
export function warn(text) {
  const id = Who.userId;
  if (!id || id === game.user.id) return ui.notifications.warn(text);
  game.socket.emit(SOCKET, { type: "warn", to: id, text });
}
