import { nonEmpty } from "./text.ts";

export const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null;

/** An object read for the named fields, each of which may be absent or of any type. */
type Fields<K extends string> = Partial<Record<K, unknown>>;

/**
 * Returns the value as an object whose named fields may be absent or of any
 * type, or undefined when it is not an object. Never throws. Unlike isRecord,
 * it names the fields, so they read with a dot under
 * noPropertyAccessFromIndexSignature.
 */
export const fieldsOf = <K extends string>(
	value: unknown,
): Fields<K> | undefined =>
	isRecord(value) ? (value as Fields<K>) : undefined;

/** Tells whether a value is an object made by a literal or `Object.create(null)`, not an array, a class instance or null. */
export const isPlainObject = (
	value: unknown,
): value is Record<string, unknown> => {
	if (typeof value !== "object" || value === null) return false;
	const proto = Object.getPrototypeOf(value);
	return proto === Object.prototype || proto === null;
};

/** Tells whether a value is a finite number above 0. Number objects are not. */
export const isPositiveNumber = (v: unknown): v is number =>
	typeof v === "number" && Number.isFinite(v) && v > 0;

/**
 * Tells whether a value is present: text counts only when it is not blank, and
 * any other value counts unless it is null or undefined.
 */
export const isSet = (v: unknown): boolean =>
	typeof v === "string"
		? nonEmpty(v) !== undefined
		: v !== undefined && v !== null;
