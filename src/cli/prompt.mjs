import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { c } from "./colors.mjs";

export class PromptSession {
  constructor(nonInteractive = false) {
    this.nonInteractive = nonInteractive;
    this.rl = nonInteractive ? null : readline.createInterface({ input, output });
  }

  close() {
    if (this.rl) {
      this.rl.close();
      this.rl = null;
    }
  }

  async text(question, defaultValue = "") {
    if (this.nonInteractive) return defaultValue;
    const hint = defaultValue ? c.dim(` [${defaultValue}]`) : "";
    const answer = (await this.rl.question(`${c.bold("?")} ${question}${hint}: `)).trim();
    return answer || defaultValue;
  }

  async confirm(question, defaultValue = true) {
    if (this.nonInteractive) return defaultValue;
    const hint = defaultValue ? "Y/n" : "y/N";
    const answer = (await this.rl.question(`${c.bold("?")} ${question} ${c.dim(`(${hint})`)}: `))
      .trim()
      .toLowerCase();
    if (!answer) return defaultValue;
    return answer === "y" || answer === "yes";
  }

  async select(question, choices, defaultIndex = 0) {
    if (this.nonInteractive) return choices[defaultIndex].value;
    console.log(`${c.bold("?")} ${question}`);
    choices.forEach((item, idx) => {
      const marker = idx === defaultIndex ? c.cyan("*") : " ";
      console.log(`  ${marker} ${c.bold(String(idx + 1))}) ${item.label}`);
      if (item.description) console.log(`       ${c.dim(item.description)}`);
    });
    while (true) {
      const raw = (
        await this.rl.question(c.dim(`  Select (1-${choices.length}) [default ${defaultIndex + 1}]: `))
      ).trim();
      if (!raw) return choices[defaultIndex].value;
      const num = Number.parseInt(raw, 10);
      if (Number.isInteger(num) && num >= 1 && num <= choices.length) {
        return choices[num - 1].value;
      }
      console.log(c.yellow(`  Invalid choice. Enter a number from 1 to ${choices.length}.`));
    }
  }
}
