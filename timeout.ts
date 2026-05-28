import { spawn } from "bun";
import { encode as encodeMacro } from "../src/pap.ts" with { type: 'macro' };
import { mergeHelp } from "../src/help.ts" with { type: 'macro' };
import { encode } from "../src/pap.ts";

const papHelp = encodeMacro(mergeHelp({
  usage: "timeout [options] duration command [args...]",
  command_desc: "Run a command with a time limit",
  flag: ["-L", "--ascii"],
  desc: [
    "Structured output mode (MarkZero result block)",
    "Display formatted output"
  ]
}));

export function help(decoder?: (pap: string) => void) {
  if (decoder) decoder(papHelp);
  else process.stdout.write(papHelp + '\n');
}

function parseToMs(s: string): number {
  const value = parseFloat(s);
  if (isNaN(value)) return 10000; // default
  if (s.endsWith('m')) return value * 60000;
  if (s.endsWith('h')) return value * 3600000;
  return value * 1000;
}

export async function run(args: string[], decoder?: (pap: string) => void) {
  const isHumanHelp = args.includes('--h') || args.includes('--ha') || args.includes('--ah') || args.includes('-hasci') || args.includes('-hascii') || args.includes('--hasci') || args.includes('--hascii');

  if (args.includes('--help') || args.includes('-h') || isHumanHelp) {
    if (isHumanHelp && !decoder) {
      const { mark0ToAscii } = await import('../.internal/pakakas-konsep/markzero-ascii.ts');
      help(mark0ToAscii);
    } else {
      help(decoder);
    }
    return;
  }

  const flags = {
    structured: args.includes("-L"),
    ascii: args.includes('--ascii') || args.includes('--a') || isHumanHelp,
  };

  const positional = args.filter(arg => arg !== "-L" && arg !== "--ascii" && arg !== "--a");

  if (positional.length < 2) {
    help();
    return;
  }

  const durationStr = positional[0];
  const commandArgs = positional.slice(1);
  const timeoutMs = parseToMs(durationStr);

  let exitCode = 0;
  let isTimeout = false;

  const isWin = process.platform === "win32";
  const cmd = commandArgs[0];
  const actualCommand = (isWin && (cmd === "echo" || cmd === "sleep")) ? "cmd" : cmd;
  const actualArgs = (isWin && cmd === "echo") ? ["/c", "echo", ...commandArgs.slice(1).map(a => a.replace(/^"(.*)"$/, '$1'))] : 
                    (isWin && cmd === "sleep") ? ["/c", "timeout", commandArgs[1], ">nul"] : 
                    commandArgs.slice(1);

  if (flags.structured || flags.ascii || decoder) {
    const proc = spawn([actualCommand, ...actualArgs], {
      stdout: "pipe",
      stderr: "pipe",
    });

    const timer = setTimeout(() => {
      isTimeout = true;
      proc.kill();
    }, timeoutMs);

    const status = await proc.exited;
    clearTimeout(timer);

    const stdout = await new Response(proc.stdout).text();
    const stderr = await new Response(proc.stderr).text();

    const result = {
      command: commandArgs.join(" "),
      status: isTimeout ? "TIMEOUT" : (status === 0 ? "OK" : status),
      stdout: stdout.trim(),
      stderr: stderr.trim()
    };

    const papData = encode([ [result] ]);
    if (flags.ascii && decoder) {
      decoder(papData);
    } else if (flags.ascii) {
      console.table([result]);
    } else {
      process.stdout.write(papData + '\n');
    }
  } else {
    const proc = spawn([actualCommand, ...actualArgs], {
      stdout: "inherit",
      stderr: "inherit",
      stdin: "inherit",
    });

    const timer = setTimeout(() => {
      isTimeout = true;
      console.error("\nprocess exited: timeout");
      proc.kill();
    }, timeoutMs);

    exitCode = await proc.exited;
    clearTimeout(timer);
    
    if (isTimeout) process.exit(124);
    process.exit(exitCode);
  }
}

if (import.meta.main) {
  run(process.argv.slice(2));
}
