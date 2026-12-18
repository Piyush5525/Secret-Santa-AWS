export function findJava(): string | null;
/** Starts DynamoDB Local (or reuses a running one). Returns a function that stops it. */
export function startDynamoLocal(): Promise<() => void>;
