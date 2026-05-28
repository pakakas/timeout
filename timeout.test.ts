import { $ } from "bun";
import { expect, test, describe } from "bun:test";
import { decode } from "../src/pap";

describe("timeout tool", () => {
  test("should run command within limit", async () => {
    const { stdout } = await $`bun timeout/timeout.ts 1s echo hello`.quiet();
    expect(stdout.toString().trim()).toBe("hello");
  });

  test("should terminate command on timeout", async () => {
    const { exitCode, stderr } = await $`bun timeout/timeout.ts 0.1s sleep 1`.quiet().nothrow();
    expect(exitCode).toBe(124);
    expect(stderr.toString()).toContain("timeout");
  });

  test("should produce MarkZero grid with -L flag", async () => {
    const { stdout } = await $`bun timeout/timeout.ts -L 1s echo structured`.quiet();
    const results = decode(stdout.toString().trim())[0];
    expect(results[0].status).toBe("OK");
    expect(results[0].stdout).toBe("structured");
  });

  test("timeout tool > help payload structure", async () => {
    const { stdout } = await $`bun timeout/timeout.ts -h`.quiet();
    const blocks = decode(stdout.toString().trim());
    expect(blocks.length).toBe(5);
    const helpMap = blocks[4];
    expect(helpMap.usage).toEqual(blocks[3]);
  });
});
