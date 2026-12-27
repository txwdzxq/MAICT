export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Random delay between finishing input and clicking send, to avoid the
 * "input and submit in the same tick" pattern that anti-bot checks flag.
 * Returns an integer in [100, 500] milliseconds.
 */
export function randomClickDelay(): number {
  return Math.floor(Math.random() * 401) + 100;
}
