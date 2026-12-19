import type { Level } from "#core/parts/part.ts";

// What a headless run proves about routing. A field the harness does not show is null.
export type Observed = {
	spawns: number;
	routed: boolean;
	line: string | null;
	tier: Level | null;
	effort: string | null;
	target: string | null;
	reply: string | null;
	// The model Jev answered as, read after the provider on the decision line.
	jev: string | null;
};

type Captured = { stdout: string; stderr: string };

// A harness joins the runner with one driver: the headless command and the parser.
export type Driver = {
	command: (prompt: string, model: string) => string[];
	// Files the command reads from its working directory.
	files?: Record<string, string>;
	parse: (out: Captured) => Observed;
};
