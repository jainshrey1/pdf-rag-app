import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, copyFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const root = resolve(import.meta.dirname, "..");
process.chdir(root);

function loadLocalEnv() {
  const envFile = resolve(root, ".env");
  if (!existsSync(envFile)) {
    copyFileSync(resolve(root, ".env.example"), envFile);
    console.log("Created .env from .env.example.");
  }

  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || match[1] in process.env) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

function run(command, args, options = {}) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, args, {
      cwd: root,
      stdio: "inherit",
      shell: process.platform === "win32",
      ...options,
    });
    child.once("error", rejectRun);
    child.once("exit", (code, signal) => {
      if (code === 0) resolveRun();
      else rejectRun(new Error(`${command} ${args.join(" ")} exited with ${signal ?? code}`));
    });
  });
}

function ollama(args, options = {}) {
  return run("ollama", args, options);
}

async function ollamaAvailable(baseUrl) {
  try {
    const response = await fetch(new URL("/api/tags", baseUrl), { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

async function ensureOllama(baseUrl) {
  if (await ollamaAvailable(baseUrl)) return;

  const host = new URL(baseUrl).hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
    throw new Error(`Ollama is not responding at ${baseUrl}. Start Ollama or check OLLAMA_BASE_URL in .env.`);
  }

  console.log("Starting the local Ollama service...");
  const service = spawn("ollama", ["serve"], {
    cwd: root,
    stdio: "ignore",
    windowsHide: true,
    shell: process.platform === "win32",
  });
  service.once("error", (error) => console.error(`Could not start Ollama: ${error.message}`));

  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await ollamaAvailable(baseUrl)) return;
    if (service.exitCode !== null) break;
    await delay(1000);
  }

  throw new Error(`Ollama did not start at ${baseUrl}. Open Ollama and run this command again.`);
}

async function ensureModel(model, installedModels) {
  if (installedModels.some((installed) => installed === model || installed.startsWith(`${model}:`))) return;
  console.log(`Downloading Ollama model ${model} (first run only)...`);
  await ollama(["pull", model]);
}

try {
  if (Number(process.versions.node.split(".")[0]) < 22 || (Number(process.versions.node.split(".")[0]) === 22 && Number(process.versions.node.split(".")[1]) < 5)) {
    throw new Error("Papertrail requires Node.js 22.5 or newer.");
  }

  loadLocalEnv();
  for (const directory of ["data/uploads", "data/database", "data/qdrant"]) mkdirSync(resolve(root, directory), { recursive: true });

  if (!existsSync(resolve(root, "node_modules"))) await run("npm", ["install"]);

  const baseUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
  try {
    await run("ollama", ["--version"], { stdio: "ignore" });
  } catch {
    throw new Error("Ollama is required. Install it from https://ollama.com/download, then run this command again.");
  }

  await ensureOllama(baseUrl);
  process.env.OLLAMA_HOST = new URL(baseUrl).host;
  const modelResponse = await fetch(new URL("/api/tags", baseUrl));
  const modelData = await modelResponse.json();
  const installedModels = Array.isArray(modelData.models) ? modelData.models.map((model) => model.name) : [];
  await ensureModel(process.env.OLLAMA_CHAT_MODEL ?? "llama3.2:3b", installedModels);
  await ensureModel(process.env.OLLAMA_EMBEDDING_MODEL ?? "nomic-embed-text", installedModels);

  console.log("Starting Papertrail. Open http://localhost:3000 when Next.js is ready.\nPress Ctrl+C to stop the app.");
  await run("npm", ["run", "dev"]);
} catch (error) {
  console.error(`\nPapertrail could not start: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
