import { appendFileSync, writeFileSync } from "fs";
import { join } from "path";

const LOG_FILE = join(process.cwd(), "shufersal-mcp-debug.log");

/**
 * Simple file logger for debugging MCP tool calls.
 * Logs are written to `shufersal-mcp-debug.log` in the project root.
 */
export const logger = {
    /** Clear the log file */
    clear() {
        try {
            writeFileSync(LOG_FILE, "");
        } catch { /* ignore */ }
    },

    /** Log a message with timestamp */
    log(tool: string, message: string) {
        const timestamp = new Date().toISOString();
        const line = `[${timestamp}] [${tool}] ${message}\n`;
        try {
            appendFileSync(LOG_FILE, line);
        } catch { /* ignore */ }
    },

    /** Log a separator for a new tool invocation */
    start(tool: string, args: Record<string, unknown>) {
        const timestamp = new Date().toISOString();
        const separator = `\n${"=".repeat(80)}\n[${timestamp}] [${tool}] INVOKED with args: ${JSON.stringify(args)}\n${"=".repeat(80)}\n`;
        try {
            appendFileSync(LOG_FILE, separator);
        } catch { /* ignore */ }
    },

    /** Log the result of a tool invocation */
    result(tool: string, data: unknown) {
        const str = typeof data === "string" ? data : JSON.stringify(data, null, 2);
        // Truncate very long results (e.g. full HTML pages)
        const truncated = str.length > 2000 ? str.substring(0, 2000) + `\n... (truncated, ${str.length} total chars)` : str;
        this.log(tool, `RESULT:\n${truncated}`);
    },

    /** Log an error */
    error(tool: string, error: unknown) {
        const msg = error instanceof Error ? `${error.message}\n${error.stack}` : String(error);
        this.log(tool, `ERROR: ${msg}`);
    },
};
