import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ensureBrowser, executeScript } from "../browser.js";
import { logger } from "../logger.js";

const TOOL_NAME = "update_shufersal_cart";


export const registerUpdateShufersalCartTool = (server: McpServer) => {
    server.registerTool(
        "update_shufersal_cart",
        {
            description: "Update quantity of a cart item or remove it. Set qty to 0 to remove the product from the cart.",
            inputSchema: {
                product_id: z.string().describe("Product ID from search results (e.g., P_7296073705291)"),
                qty: z.number().min(0).describe("New quantity for the product. Set to 0 to remove from cart."),
                sellingMethod: z.string().optional().default("BY_UNIT").describe("Selling method (BY_UNIT or BY_WEIGHT)"),
                comment: z.string().optional().describe("Optional comment for the product"),
            }
        },
        async ({ product_id, qty, sellingMethod, comment }: { product_id: string, qty: number, sellingMethod?: string, comment?: string }) => {
            logger.start(TOOL_NAME, { product_id, qty, sellingMethod, comment });
            try {
                const page = await ensureBrowser();
                const currentUrl = page.url();
                logger.log(TOOL_NAME, `Current URL: ${currentUrl}`);

                if (!currentUrl.includes("shufersal")) {
                    logger.log(TOOL_NAME, "ERROR: Not on Shufersal website");
                    return {
                        content: [{
                            type: "text" as const,
                            text: "Please open the Shufersal website first using the 'open_shufersal' tool",
                        }],
                        isError: true,
                    };
                }

                const updateCartFunction = async (runArgs: {
                    product_id: string,
                    qty: number,
                    sellingMethod: string,
                    comment: string,
                }) => {
                    const debug: string[] = [];

                    // List all cart items in the DOM for debugging
                    const allArticles = document.querySelectorAll("article[data-product-code]");
                    debug.push(`[DEBUG] Found ${allArticles.length} cart item(s) in DOM:`);
                    allArticles.forEach((el) => {
                        debug.push(`  - code=${el.getAttribute("data-product-code")}, entry=${el.getAttribute("data-entry-number")}, qty=${el.getAttribute("data-entry-qty")}`);
                    });

                    // Find the entry number from the DOM
                    const article = document.querySelector(`article[data-product-code="${runArgs.product_id}"]`);
                    if (!article) {
                        debug.push(`[DEBUG] Product ${runArgs.product_id} NOT found in DOM`);
                        return { error: `Product ${runArgs.product_id} not found in cart`, debug };
                    }

                    const entryNumber = article.getAttribute("data-entry-number");
                    const currentQty = article.getAttribute("data-entry-qty");
                    debug.push(`[DEBUG] Found product: entryNumber=${entryNumber}, currentQty=${currentQty}`);

                    if (entryNumber === null) {
                        return { error: `Could not find entry number for product ${runArgs.product_id}`, debug };
                    }

                    // Build cart context (passed as search params via ajaxCall)
                    const cartContext: Record<string, string> = {
                        openFrom: "CART",
                        recommendationType: "REGULAR",
                    };
                    if (runArgs.qty === 0) {
                        cartContext.action = "remove";
                    }

                    // Build the URL with query params (matching sniffed requests)
                    const queryParams = new URLSearchParams();
                    queryParams.set("entryNumber", entryNumber);
                    queryParams.set("qty", runArgs.qty.toString());
                    queryParams.set("sellingMethod", runArgs.sellingMethod);
                    queryParams.set("comment", runArgs.comment);
                    const updateUrl = `/cart/update?${queryParams.toString()}`;

                    debug.push(`[DEBUG] Calling ajaxCall with url=${updateUrl}`);
                    debug.push(`[DEBUG] cartContext=${JSON.stringify(cartContext)}`);

                    try {
                        const response = await window.ajaxCall(
                            updateUrl,
                            "",
                            () => { },
                            null,
                            cartContext
                        );
                        debug.push(`[DEBUG] ajaxCall response type: ${typeof response}`);
                        debug.push(`[DEBUG] ajaxCall response preview: ${String(response).substring(0, 500)}`);
                        return { response: String(response), success: true, debug };
                    } catch (err) {
                        debug.push(`[DEBUG] ajaxCall error: ${err}`);
                        return { error: `ajaxCall failed: ${err}`, debug };
                    }
                };

                const result = await executeScript(updateCartFunction, [{
                    product_id,
                    qty,
                    sellingMethod: sellingMethod || "BY_UNIT",
                    comment: comment || "",
                }]);

                const scriptResult = result.result as { response?: string, success?: boolean, error?: string, debug?: string[] };
                const debugLog = [
                    ...(scriptResult.debug || []),
                    `[DEBUG] Console logs: ${result.logs.length}`,
                    ...result.logs,
                ].join("\n");

                // Log everything to file
                logger.log(TOOL_NAME, debugLog);
                if (scriptResult.response) {
                    logger.log(TOOL_NAME, `Full response (${scriptResult.response.length} chars):`);
                    logger.result(TOOL_NAME, scriptResult.response);
                }

                if (scriptResult.error) {
                    logger.error(TOOL_NAME, scriptResult.error);
                    return {
                        content: [{
                            type: "text" as const,
                            text: `${scriptResult.error}\n\n${debugLog}`,
                        }],
                        isError: true,
                    };
                }

                const action = qty === 0 ? "removed from" : "updated in";
                const success = scriptResult.success === true;
                logger.log(TOOL_NAME, `Result: success=${success}, action=${action}`);

                return {
                    content: [{
                        type: "text",
                        text: `Product ${success ? `successfully ${action}` : `failed to update in`} cart\n\n${debugLog}`,
                    }],
                    isError: !success,
                };
            } catch (error) {
                logger.error(TOOL_NAME, error);
                return {
                    content: [{
                        type: "text",
                        text: `Error updating cart: ${(error as Error).message}\nStack: ${(error as Error).stack}`,
                    }],
                    isError: true,
                };
            }
        }
    );
};
