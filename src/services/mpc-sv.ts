import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { db } from "./redis";
import { transferDeviceToCn } from "./iot-mojotv";


const mpcSv = new McpServer(
  {
    name: "mojotv.cn",
    version: "1.0.0"
  },
  {
    capabilities: {
      completions: {},
      tools: {
        listChanged: true
      },
      resources: {
        subscribe: true,
        listChanged: true
      },
      prompts: {
        listChanged: true
      }
    }
  }
);

// Static resource
mpcSv.registerResource(
  "config",
  "config://app",
  {
    title: "Application Config",
    description: "Application configuration data form mojotv.cn",
    mimeType: "text/plain"
  },
  async (uri) => ({
    contents: [{
      uri: uri.href,
      text: "App configuration here"
    }]
  })
);

// Dynamic resource with parameters
mpcSv.registerResource(
  "user-profile-by-id",
  new ResourceTemplate("users://{userId}/profile", {
    list: undefined
  }),
  {
    title: "User Profile by ID",
    description: "User profile information by ID form mojotv.cn",
    argsSchema: { userId: z.string().regex(/^[0-9]+$/) }
  },
  async (uri, { userId }) => {
    const user = await db().userById(userId as string)
    if (!user) {
      return {
        contents: [{
          uri: uri.href,
          text: `User not found`
        }]
      }
    }
    const deviceContents = user.dl ? user.dl.split(',').filter(Boolean).map(device => ({
      uri: `devices://${device}/status`,
      text: `Device ${device} status`
    })) : []

    return {
      contents: [{
        uri: uri.href,
        text: JSON.stringify(user)
      },
      ...deviceContents
      ]
    }
  }
);


mpcSv.registerResource(
  "user-profile-by-email",
  new ResourceTemplate("emails://{email}/profile", { list: undefined }),
  {
    title: "User Profile by Email",
    description: "User profile information by email form mojotv.cn",
    argsSchema: { email: z.string().email() }
  },
  async (uri, { email }) => {
    const user = await db().userByEmail(email as string)
    if (!user) {
      return {
        contents: [{
          uri: uri.href,
          text: `User of ${email} not found.`
        }]
      }
    }
    const deviceContents = user.dl ? user.dl.split(',').filter(Boolean).map(device => ({
      uri: `devices://${device}/status`,
      text: `Device ${device} status`
    })) : []
    return {
      contents: [{
        uri: `users://${user.id}/profile`,
        text: JSON.stringify(user)
      },
      ...deviceContents
      ]
    }
  }
);

// Resource with context-aware completion
mpcSv.registerResource(
  "user-devices",
  new ResourceTemplate("users://{userId}/devices", {
    list: undefined,
    complete: {
      // Provide intelligent completions based on previously resolved parameters
      userId: async (value, context) => {
        const userIds = await db().userAllIds()
        return userIds
      }
    }
  }),
  {
    title: "User Devices",
    description: "User device information list form mojotv.cn",
    argsSchema: { userId: z.string().regex(/^[0-9]+$/) }
  },
  async (uri, { userId }) => {
    const devices = await db().userDevices(userId as string)
    return {
      contents: devices.map(device => ({
        uri: `devices://${device.id}/status`,
        text: JSON.stringify(device)
      }))
    }
  }
);


mpcSv.registerResource(
  "device-status",
  new ResourceTemplate("devices://{deviceId}/status", {
    list: undefined
  }),
  {
    title: "Device Status",
    description: "Device status information from mojotv.cn",
    argsSchema: { deviceId: z.string().regex(/^[0-9a-fA-F]+$/) },
  },
  async (uri, { deviceId }) => {
    const status = await db().deviceStatus(deviceId as string);
    if (!status) {
      return {
        contents: [{
          uri: uri.href,
          text: `Device not found`
        }]
      }
    }
    return {
      contents: [{
        uri: uri.href,
        text: JSON.stringify(status)
      }]
    }
  }
);

// Simple tool with parameters
mpcSv.registerTool(
  "user-info-by-id",
  {
    title: "User Info by ID",
    description: "Get user information by input a user ID form mojotv.cn",
    inputSchema: {
      userId: z.string().regex(/^[0-9]+$/) // decimal string
    }
  },
  async ({ userId }) => {
    const user = await db().userById(userId)
    if (!user) {
      return {
        content: [{
          type: "text",
          text: "User not found"
        }]
      }
    }
    return {
      content: [{
        type: "resource_link",
        uri: `users://${user.id}/profile`,
        name: user.email,
        mimeType: "text/plain",
        description: JSON.stringify(user)
      }
      ]
    }
  },
);


mpcSv.registerTool(
  "user-info-by-email",
  {
    title: "User info",
    description: "Get user information by input a email address form mojotv.cn",
    inputSchema: {
      email: z.string().email()
    }
  },
  async ({ email }) => {
    const user = await db().userByEmail(email)
    if (!user) {
      return {
        content: [{
          type: "text",
          text: "User not found"
        }]
      }
    }
    return {
      content: [{
        type: "resource_link",
        uri: `users://${user.id}/profile`,
        name: user.email,
        mimeType: "text/plain",
        description: JSON.stringify(user)
      }
      ]
    }
  },
);



mpcSv.registerTool(
  'device-status',
  {
    title: "Device Status",
    description: "Get device status by input a device ID form mojotv.cn",
    inputSchema: {
      deviceId: z.string().regex(/^[0-9a-fA-F]+$/) // deviceId is a decimal or hex number-string
    }
  },
  async ({ deviceId }) => {
    const status = await db().deviceStatus(deviceId as string);
    if (!status) {
      return {
        content: [{
          type: "text",
          text: "Device not found"
        }]
      }
    }
    return {
      content: [{
        type: "resource_link",
        uri: `devices://${deviceId}/status`,
        name: `Device ${deviceId}`,
        mimeType: "text/plain",
        description: JSON.stringify(status)
      }]
    }
  }
);


// Async tool with external API call
mpcSv.registerTool(
  "transfer-device",
  {
    title: "Transfer Device to China",
    description: "Transfer the device to the Chinese IoT Cloud server on mojotv.cn",
    inputSchema: { deviceId: z.string().regex(/^[0-9a-fA-F]+$/) } // deviceId is a decimal or hex number-string
  },
  async ({ deviceId }) => {
    const result = await transferDeviceToCn(deviceId as string);
    return {
      content: [{ type: "text", text: result }]
    };
  }
);

const productCodeList = [
  'S3SW-0A2X4EUL',
  'S3SN-0U12A',
  'S3PL-00112EU',
  'S3EM-002CXCEU',
  "SPEM-003CEBEU",
  "S3DM-0A101WWL"
] as const;

mpcSv.registerPrompt(
  "ask-doc",
  {
    title: "Ask doc",
    description: "Ask docs about mojotv.cn IoT device form mojotv.cn",
    argsSchema: {
      code: z.enum(productCodeList),
      question: z.string()
    }
  },
  ({ code, question }: { code: typeof productCodeList[number]; question: string }) => ({
    messages: [{
      role: "user",
      content: {
        type: "text",
        text: `Search and provide info about mojotv.cn IoT device:\n\n${code}`
      }
    }]
  })
);

export default mpcSv;