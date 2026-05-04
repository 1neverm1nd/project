import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  getUnexportedLabeledIncidents,
  markIncidentsLabelExported,
} from "../server/db";

type LabeledExportRow = {
  incidentId: number;
  timestamp: string | null;
  text: string;
  label: string;
};

function parseArgValue(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

async function main() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);

  const limitRaw = parseArgValue("--limit");
  const limit = limitRaw ? Number(limitRaw) : 1000;

  const outJson =
    parseArgValue("--outJson") ??
    path.join(__dirname, "..", "ml_models", "labeled_incidents.json");

  const outCsv =
    parseArgValue("--outCsv") ??
    path.join(__dirname, "..", "ml_models", "labeled_incidents.csv");

  const exportedAt = new Date();

  const incidents = await getUnexportedLabeledIncidents(limit);

  const rows: LabeledExportRow[] = (incidents as any[])
    .filter((i) => typeof i.userMlClass === "string" && typeof i.rawLog === "string")
    .map((i) => ({
      incidentId: Number(i.id),
      timestamp: i.labeledAt ? new Date(i.labeledAt).toISOString() : null,
      text: i.rawLog,
      label: String(i.userMlClass),
    }));

  if (rows.length === 0) {
    console.log("No new labeled incidents to export.");
    return;
  }

  // JSON export (consumed by train-ml-model.py)
  await fs.writeFile(outJson, JSON.stringify(rows, null, 2), "utf-8");

  // CSV export (optional convenience)
  const csvHeader = ["incidentId", "timestamp", "label", "text"];
  const escapeCsv = (value: unknown) => {
    const s = value === null || value === undefined ? "" : String(value);
    // Double quotes per CSV escaping rules
    const escaped = s.replace(/"/g, '""');
    return `"${escaped}"`;
  };

  const csvLines = [
    csvHeader.join(","),
    ...rows.map((r) =>
      [r.incidentId, r.timestamp ?? "", r.label, r.text].map(escapeCsv).join(",")
    ),
  ];
  await fs.writeFile(outCsv, csvLines.join("\n"), "utf-8");

  await markIncidentsLabelExported(
    rows.map((r) => r.incidentId),
    exportedAt,
  );

  console.log(`Exported ${rows.length} labeled incidents to:`);
  console.log(`- ${outJson}`);
  console.log(`- ${outCsv}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[export-labeled-incidents] Failed:", err);
    process.exit(1);
  });

