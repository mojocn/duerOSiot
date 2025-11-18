import { Context, Hono } from 'hono';
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import { randomUUID } from 'node:crypto';
import mpcSv from '../services/mpc-sv';

import { toFetchResponse, toReqRes } from 'fetch-to-node';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';



const mcpSvr = new Hono();

mcpSvr.post("/", async (c) => {
    const { req, res } = toReqRes(c.req.raw);
    try {
        const transport: StreamableHTTPServerTransport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
        });
        res.on('close', () => {
            console.log('Request closed');
            transport.close();
            mpcSv.close();
        });
        await mpcSv.connect(transport);
        await transport.handleRequest(req, res, await c.req.json());
        return toFetchResponse(res);
    } catch (error) {
        console.error('Error handling MCP request:', error);
        if (!res.headersSent) {
            return c.json({
                jsonrpc: '2.0',
                error: {
                    code: -32603,
                    message: 'Internal server error',
                },
                id: null,
            }, { status: 500 });
        }
    }
});


const handleSessionRequest = async (c: Context) => {

    return c.json(
        {
            jsonrpc: "2.0",
            error: {
                code: -32000,
                message: "Method not allowed."
            },
            id: null,
        },
        { status: 405 }
    );

};

mcpSvr.get("/", handleSessionRequest);
mcpSvr.delete("/", handleSessionRequest);







// to support multiple simultaneous connections we have a lookup object from
// sessionId to transport
const transports: { [sessionId: string]: StreamableHTTPServerTransport } = {};


mcpSvr.post("/state", async (c) => {
    const { req, res } = toReqRes(c.req.raw);
    const sessionId = c.req.header('mcp-session-id') || '';

    let transport: StreamableHTTPServerTransport;
    if (sessionId && transports[sessionId]) {
        // Reuse existing transport
        transport = transports[sessionId];
    } else if (!sessionId ) {
        transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: randomUUID,
            onsessioninitialized: (sessionId) => {
                transports[sessionId] = transport;
            },
            onsessionclosed(sessionId) {
                delete transports[sessionId];
            },
        });
        await mpcSv.connect(transport);
    } else {
        return c.json(
            {
                jsonrpc: "2.0",
                error: {
                    code: -32603,
                    message: "Internal server error",
                },
                id: null,
            },
            { status: 503 }
        );
    }


    await transport.handleRequest(req, res, await c.req.json());
    res.on("close", () => {
        console.log("Request closed");
        transport.close();
        mpcSv.close();
    });
    return toFetchResponse(res);

});

const handleSessionRequestWithState = async (c: Context) => {
    const sessionId = c.req.header('mcp-session-id') || '';
    if (!sessionId || !transports[sessionId]) {
        return; c.json({
            jsonrpc: "2.0",
            error: {
                code: -32602,
                message: "Invalid or missing session ID",
            },
            id: null,
        }, { status: 400 });
    }
    const { req, res } = toReqRes(c.req.raw);

    const transport = transports[sessionId];
    await transport.handleRequest(req, res);
    return toFetchResponse(res);

};

mcpSvr.get("/state", handleSessionRequestWithState);
mcpSvr.delete("/state", handleSessionRequestWithState);



export default mcpSvr;