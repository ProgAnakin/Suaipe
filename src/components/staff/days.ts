// Days and times as the staff say them (the viewer's local time).

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** Today / Yesterday / Tomorrow / 28 December. */
export function dayLabel(at: string | number): string {
  const d = new Date(at), now = new Date();
  for (const [shift, word] of [[0, "Today"], [-1, "Yesterday"], [1, "Tomorrow"]] as const) {
    const day = new Date(now);
    day.setDate(now.getDate() + shift);
    if (sameDay(d, day)) return word;
  }
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
}

export const timeOnly = (at: string | number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/** "Today at 09:44"; inside a sentence: "today at 09:44". */
export const when = (at: string | number) => `${dayLabel(at)} at ${timeOnly(at)}`;
export const whenInside = (at: string | number) => when(at).replace(/^(Today|Yesterday|Tomorrow)/, (w) => w.toLowerCase());

/** A list in the order it came, in one group per day. */
export function byDay<T extends { created_at: string }>(items: T[]): [string, T[]][] {
  const groups: [string, T[]][] = [];
  for (const item of items) {
    const label = dayLabel(item.created_at);
    if (groups.at(-1)?.[0] === label) groups.at(-1)![1].push(item);
    else groups.push([label, [item]]);
  }
  return groups;
}
