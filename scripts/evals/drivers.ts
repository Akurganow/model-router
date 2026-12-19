import { claude } from "./claude.ts";
import { omp } from "./omp.ts";
import type { Driver } from "./types.ts";

// A new harness adds its driver file, one line here, and its install and key steps in the workflow.
export const DRIVERS: Readonly<Record<string, Driver>> = { claude, omp };
