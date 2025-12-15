import express from "express";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import OpenAI from "openai";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

if (!process.env.OPENAI_API_KEY) {
  console.error("OPENAI_API_KEY missing in .env");
  process.exit(1);
}

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.use(express.json({ limit: "1mb" }));
app.use(express.static("public"));

function loadKnowledge() {
  const fp = path.join(process.cwd(), "data", "business_knowledge.md");
  try {
    return fs.readFileSync(fp, "utf8");
  } catch {
    return "";
  }
}

function extractError(err) {
  const status = err && (err.status || (err.response && err.response.status));
  const msg =
    (err && err.message) ||
    (err &&
      err.response &&
      err.response.data &&
      err.response.data.error &&
      err.response.data.error.message) ||
    "Unknown error";
  return { status: status || null, message: msg };
}

app.get("/api/health", async (req, res) => {
  try {
    const r = await client.responses.create({
      model: "gpt-5-mini",
      input: "Say ok"
    });
    res.json({ ok: true, output: r.output_text || "" });
  } catch (err) {
    const e = extractError(err);
    console.error("Health error:", e);
    res.status(500).json({ ok: false, error: e });
  }
});

// Save leads locally for now (later you can send to email/CRM)
app.post("/api/lead", async (req, res) => {
  try {
    const lead = req.body || {};
    const outPath = path.join(process.cwd(), "data", "leads.jsonl");

    const record = {
      ts: new Date().toISOString(),
      ...lead
    };

    fs.appendFileSync(outPath, JSON.stringify(record) + "\n", "utf8");
    res.json({ ok: true });
  } catch (err) {
    console.error("Lead save error:", err?.message || err);
    res.status(500).json({ ok: false, error: "Could not save lead" });
  }
});

app.post("/api/chat", async (req, res) => {
  try {
    const body = req.body || {};
    const message = body.message;
    const history = Array.isArray(body.history) ? body.history : [];

    if (!message || typeof message !== "string") {
      res.status(400).json({ error: "Missing message" });
      return;
    }

    const knowledge = loadKnowledge();

    const instructions =
      "You are the website assistant.\n" +
      "Only answer using the BUSINESS KNOWLEDGE below.\n" +
      "If not covered, ask one short clarifying question or tell them to contact us.\n" +
      "Never invent pricing, availability, guarantees, or policies.\n" +
      "Your goal is to book a demo or capture lead details.\n" +
      "When appropriate, ask for: name, phone, trade, suburb, and what they need.\n" +
      "Keep replies concise.\n\n" +
      "BUSINESS KNOWLEDGE:\n" +
      knowledge;

    const input = history.concat([{ role: "user", content: message }]);

    const response = await client.responses.create({
      model: "gpt-5-mini",
      instructions,
      input
    });

    const reply = response.output_text || "";
    if (!reply) {
      res.status(500).json({ error: "No text output returned" });
      return;
    }

    res.json({ reply });
  } catch (err) {
    const e = extractError(err);
    console.error("Chat error:", e);
    res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => {
  console.log("Server running at http://localhost:" + PORT);
  console.log("Health check at http://localhost:" + PORT + "/api/health");
});

