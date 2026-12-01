import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_PATH = path.resolve(__dirname, "../../package.json");
const PKG = JSON.parse(fs.readFileSync(PKG_PATH, "utf-8"));

export const PKG_NAME = PKG.name;
export const PKG_VERSION = PKG.version;
