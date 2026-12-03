/* Sample PDFs for the demo: a fictional company's board minutes, share purchase agreement and salary report.
   They are ready-made files in public/samples; their generator lives outside the app. */
import type { VaultFile } from "@/domain/vault";

export interface Sample {
  id: string;
  label: string;
  name: string;
}

export const SAMPLE_FILES: Sample[] = [
  { id: "minutes", label: "Board minutes", name: "board-minutes-2026-11.pdf" },
  { id: "contract", label: "Acquisition contract", name: "acquisition-contract-draft.pdf" },
  { id: "salaries", label: "Salary report", name: "salary-report-2026.pdf" },
];

/** Fetches a sample from public/samples. */
export async function loadSample(s: Sample): Promise<VaultFile> {
  const res = await fetch(`/samples/${s.name}`);
  if (!res.ok) throw new Error(`The sample “${s.label}” couldn't be loaded.`);
  const blob = await res.blob();
  return { name: s.name, size: blob.size, type: "application/pdf", blob };
}
