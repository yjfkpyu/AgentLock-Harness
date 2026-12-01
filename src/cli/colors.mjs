const isTTY = process.stdout.isTTY && !process.env.NO_COLOR;
const wrap = (code) => (str) => (isTTY ? `\x1b[${code}m${str}\x1b[0m` : String(str));

export const c = {
  bold: wrap("1"),
  dim: wrap("2"),
  red: wrap("31"),
  green: wrap("32"),
  yellow: wrap("33"),
  blue: wrap("34"),
  cyan: wrap("36"),
};

export function banner(title, subtitle = "") {
  const line = "═".repeat(68);
  console.log("");
  console.log(c.cyan(line));
  console.log(c.bold(c.cyan(`  ${title}`)));
  if (subtitle) console.log(c.dim(`  ${subtitle}`));
  console.log(c.cyan(line));
  console.log("");
}

export function step(num, total, text) {
  console.log(c.bold(c.blue(`[${num}/${total}] ${text}`)));
}

export function ok(msg) {
  console.log(`  ${c.green("✔")} ${msg}`);
}

export function warn(msg) {
  console.log(`  ${c.yellow("▲")} ${msg}`);
}

export function fail(msg) {
  console.log(`  ${c.red("✖")} ${msg}`);
}

export function info(msg) {
  console.log(`  ${c.cyan("ℹ")} ${msg}`);
}
