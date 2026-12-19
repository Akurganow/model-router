import { errorText } from "#utils/error.ts";

export const EXIT_USAGE = 2;
export const EXIT_INTERRUPTED = 130;

/** Runs the work and returns 0, or prints the error it throws and returns 1. */
export function exitCodeOf(work: () => void): number {
	try {
		work();
		return 0;
	} catch (error) {
		console.error(errorText(error));
		return 1;
	}
}
